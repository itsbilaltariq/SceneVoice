"""Runtime settings. Every value can be overridden in backend/.env or the environment.

The defaults are tuned for a CPU-only laptop with less than 8 GB of RAM:
  * YOLO11n        ~6 MB    object detection
  * EasyOCR (en)   ~100 MB  text recognition
  * SmolVLM-256M   ~1 GB    scene description (Hugging Face, 256M parameters)
No API keys are needed; everything runs locally after the first model download.
"""

import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")


def _bool(name: str, default: bool) -> bool:
    value = os.getenv(name)
    if value is None or value.strip() == "":
        return default
    return value.strip().lower() in ("1", "true", "yes", "on")


def _float(name: str, default: float) -> float:
    value = os.getenv(name)
    return default if value is None or value.strip() == "" else float(value)


def _int(name: str, default: int) -> int:
    value = os.getenv(name)
    return default if value is None or value.strip() == "" else int(value)


def _list(name: str, default: str) -> list[str]:
    return [part.strip() for part in os.getenv(name, default).split(",") if part.strip()]


# General
USE_MOCK = _bool("USE_MOCK", False)
PRELOAD_MODELS = _bool("PRELOAD_MODELS", True)
TORCH_THREADS = _int("TORCH_THREADS", max(1, min(4, (os.cpu_count() or 4))))
MAX_IMAGE_PX = _int("MAX_IMAGE_PX", 1024)
CORS_ORIGINS = _list("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")
LOG_DIR = Path(os.getenv("LOG_DIR", str(BASE_DIR / "logs")))
WEIGHTS_DIR = Path(os.getenv("WEIGHTS_DIR", str(BASE_DIR / "weights")))

# Object detection (Ultralytics YOLO)
YOLO_MODEL = os.getenv("YOLO_MODEL", "yolo11n.pt")
YOLO_CONF = _float("YOLO_CONF", 0.35)
YOLO_IMGSZ = _int("YOLO_IMGSZ", 640)
YOLO_MAX_OBJECTS = _int("YOLO_MAX_OBJECTS", 20)

# Text recognition (EasyOCR)
OCR_ENABLED = _bool("OCR_ENABLED", True)
OCR_LANGS = _list("OCR_LANGS", "en")
OCR_MIN_CONF = _float("OCR_MIN_CONF", 0.35)
OCR_MAX_PX = _int("OCR_MAX_PX", 896)

# Scene description (Hugging Face vision-language model)
#   VLM_MODEL=HuggingFaceTB/SmolVLM-256M-Instruct      (default, instruction-following, ~1 GB RAM)
#   VLM_MODEL=Salesforce/blip-image-captioning-base    (captioning only, ~1 GB RAM, slightly faster)
#   VLM_ENABLED=false                                  (detections-only summary, lowest RAM)
VLM_ENABLED = _bool("VLM_ENABLED", True)
VLM_MODEL = os.getenv("VLM_MODEL", "HuggingFaceTB/SmolVLM-256M-Instruct")
VLM_IMAGE_PX = _int("VLM_IMAGE_PX", 512)
VLM_MAX_NEW_TOKENS = _int("VLM_MAX_NEW_TOKENS", 48)
