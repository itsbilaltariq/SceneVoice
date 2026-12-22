"""Model registry: loads each model once, in the background, and reports its state.

States: idle -> loading -> ready | error, or "disabled" when switched off in config.
The API stays responsive while models load; /health shows progress to the UI.
"""

from __future__ import annotations

import threading
import time
from dataclasses import dataclass, field
from typing import Any, Callable

import numpy as np

import config


@dataclass
class ModelSlot:
    key: str
    label: str
    model_id: str
    loader: Callable[[], Any]
    enabled: bool = True
    state: str = "idle"
    error: str | None = None
    load_ms: int | None = None
    instance: Any = None
    _ready: threading.Event = field(default_factory=threading.Event)
    _load_lock: threading.Lock = field(default_factory=threading.Lock)
    # One inference at a time per model: these models are not thread-safe.
    run_lock: threading.Lock = field(default_factory=threading.Lock)

    def __post_init__(self):
        if not self.enabled:
            self.state = "disabled"
            self._ready.set()

    def load(self) -> None:
        if not self.enabled:
            return
        with self._load_lock:
            if self.state in ("ready", "error"):
                return
            self.state = "loading"
            started = time.perf_counter()
            try:
                self.instance = self.loader()
                self.state = "ready"
            except Exception as exc:  # report the failure instead of crashing the server
                self.error = f"{type(exc).__name__}: {exc}"[:300]
                self.state = "error"
                print(f"[models] {self.key} failed to load: {self.error}")
            finally:
                self.load_ms = int((time.perf_counter() - started) * 1000)
                self._ready.set()
        if self.state == "ready":
            print(f"[models] {self.key} ready in {self.load_ms} ms ({self.model_id})")

    def get(self, wait_s: float = 0.0):
        """Return the loaded model, waiting up to wait_s seconds if it is still loading."""
        if self.state == "idle" and self.enabled:
            threading.Thread(target=self.load, daemon=True).start()
        if wait_s > 0:
            self._ready.wait(wait_s)
        return self.instance if self.state == "ready" else None

    def describe(self) -> dict:
        return {
            "label": self.label,
            "model": self.model_id,
            "state": self.state,
            "load_ms": self.load_ms,
            "error": self.error,
        }


def _configure_torch():
    import torch

    torch.set_num_threads(config.TORCH_THREADS)
    return torch


# ---- Loaders --------------------------------------------------------------------------


def _load_detector():
    _configure_torch()
    from ultralytics import YOLO

    config.WEIGHTS_DIR.mkdir(parents=True, exist_ok=True)
    weights = config.YOLO_MODEL
    local = config.WEIGHTS_DIR / weights
    model = YOLO(str(local) if local.exists() or "/" not in weights else weights)
    # Warm-up pass so the first real request is not slowed by lazy initialisation.
    model.predict(np.zeros((320, 320, 3), dtype=np.uint8), imgsz=320, verbose=False)
    return model


def _load_ocr():
    _configure_torch()
    import easyocr

    return easyocr.Reader(config.OCR_LANGS, gpu=False, verbose=False)


class _HFDescriber:
    """Wraps a small Hugging Face image-to-text model behind one describe() call."""

    def __init__(self, model_id: str):
        torch = _configure_torch()
        self.torch = torch
        self.model_id = model_id
        self.kind = "caption" if "blip" in model_id.lower() else "chat"
        if self.kind == "caption":
            from transformers import BlipForConditionalGeneration, BlipProcessor

            self.processor = BlipProcessor.from_pretrained(model_id)
            self.model = BlipForConditionalGeneration.from_pretrained(model_id, dtype=torch.float32)
        else:
            from transformers import AutoModelForImageTextToText, AutoProcessor

            # One 512 px tile instead of several: ~64 image tokens, fast on a laptop CPU.
            self.processor = AutoProcessor.from_pretrained(
                model_id,
                do_image_splitting=False,
                size={"longest_edge": config.VLM_IMAGE_PX},
            )
            self.model = AutoModelForImageTextToText.from_pretrained(
                model_id, dtype=torch.float32, low_cpu_mem_usage=True
            )
        self.model.eval()

    def describe(self, image, prompt: str) -> str:
        torch = self.torch
        with torch.inference_mode():
            if self.kind == "caption":
                inputs = self.processor(images=image, text="a photography of", return_tensors="pt")
                output = self.model.generate(**inputs, max_new_tokens=config.VLM_MAX_NEW_TOKENS, num_beams=1)
                return self.processor.decode(output[0], skip_special_tokens=True)
            messages = [{"role": "user", "content": [{"type": "image"}, {"type": "text", "text": prompt}]}]
            text = self.processor.apply_chat_template(messages, add_generation_prompt=True)
            inputs = self.processor(text=text, images=[image], return_tensors="pt")
            output = self.model.generate(
                **inputs,
                max_new_tokens=config.VLM_MAX_NEW_TOKENS,
                do_sample=False,
                repetition_penalty=1.15,
            )
            new_tokens = output[:, inputs["input_ids"].shape[1] :]
            return self.processor.batch_decode(new_tokens, skip_special_tokens=True)[0]


def _load_vlm():
    describer = _HFDescriber(config.VLM_MODEL)
    from PIL import Image

    describer.describe(Image.new("RGB", (64, 64), (120, 120, 120)), "Describe this image.")  # warm-up
    return describer


def _short_name(model_id: str) -> str:
    name = model_id.split("/")[-1]
    return name.replace("-Instruct", "").replace("-image-captioning", "").replace(".pt", "")


SLOTS: dict[str, ModelSlot] = {
    "detector": ModelSlot("detector", _short_name(config.YOLO_MODEL).replace("yolo", "YOLO"), config.YOLO_MODEL, _load_detector),
    "ocr": ModelSlot("ocr", "EasyOCR", f"easyocr ({'+'.join(config.OCR_LANGS)})", _load_ocr, enabled=config.OCR_ENABLED),
    "vlm": ModelSlot("vlm", _short_name(config.VLM_MODEL), config.VLM_MODEL, _load_vlm, enabled=config.VLM_ENABLED),
}


def preload_in_background() -> None:
    """Load models one after another (not in parallel) to keep peak RAM low."""

    def run():
        for slot in SLOTS.values():
            slot.load()

    threading.Thread(target=run, name="model-preload", daemon=True).start()


def status() -> dict:
    return {key: slot.describe() for key, slot in SLOTS.items()}
