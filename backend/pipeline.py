"""Analysis pipeline: OpenCV decode -> YOLO objects -> EasyOCR text -> VLM description.

Each stage is timed. A stage whose model is unavailable is skipped with a plain-language
warning instead of failing the whole request, so the user always gets an answer.
"""

from __future__ import annotations

import base64
import re
import time
import uuid
from concurrent.futures import ThreadPoolExecutor

import cv2
import numpy as np

import config
from models import SLOTS

TASKS = ("objects", "text", "describe")
_POOL = ThreadPoolExecutor(max_workers=4, thread_name_prefix="stage")


class ImageError(ValueError):
    """The submitted image is missing or cannot be decoded (client error)."""


class ModelUnavailable(RuntimeError):
    """No model could serve the request (server error)."""


def _ms(start: float) -> int:
    return int((time.perf_counter() - start) * 1000)


# ---- Image --------------------------------------------------------------------------------


def decode_image(data_url) -> np.ndarray:
    if not data_url or not isinstance(data_url, str):
        raise ImageError("No image was received. Capture a frame or choose a photo.")
    payload = data_url.split(",", 1)[1] if data_url.startswith("data:") and "," in data_url else data_url
    try:
        raw = base64.b64decode(payload, validate=False)
    except Exception as exc:
        raise ImageError("The image data is not valid. Try capturing again.") from exc
    image = cv2.imdecode(np.frombuffer(raw, dtype=np.uint8), cv2.IMREAD_COLOR)
    if image is None:
        raise ImageError("The image could not be read. Try capturing again.")
    height, width = image.shape[:2]
    longest = max(height, width)
    if longest > config.MAX_IMAGE_PX:
        scale = config.MAX_IMAGE_PX / longest
        image = cv2.resize(image, (round(width * scale), round(height * scale)), interpolation=cv2.INTER_AREA)
    return image


def image_quality(image: np.ndarray) -> list[str]:
    """Cheap OpenCV checks that turn into actionable advice for the user."""
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    tips = []
    brightness = float(gray.mean())
    if brightness < 45:
        tips.append("The image is very dark. Turn on a light or move toward a window.")
    elif brightness > 225:
        tips.append("The image is very bright. Avoid pointing at a light or window.")
    if cv2.Laplacian(gray, cv2.CV_64F).var() < 25:
        tips.append("The image looks blurry. Hold the camera still for a moment.")
    return tips


# ---- Spatial language ---------------------------------------------------------------------


def position(box, width: int, height: int) -> dict:
    x, y, w, h = box
    cx = (x + w / 2) / width
    area = (w * h) / (width * height)
    horizontal = "left" if cx < 0.36 else "right" if cx > 0.64 else "center"
    distance = "close" if area > 0.18 else "nearby" if area > 0.035 else "far"
    return {"horizontal": horizontal, "distance": distance}


def _phrase(pos: dict) -> str:
    side = "straight ahead" if pos["horizontal"] == "center" else f"on your {pos['horizontal']}"
    if pos["distance"] == "close":
        return f"{side}, close to you"
    if pos["distance"] == "far":
        return f"{side}, further away"
    return side


# ---- Stages -------------------------------------------------------------------------------


def detect_objects(image: np.ndarray) -> list[dict]:
    model = SLOTS["detector"].get(wait_s=30)
    if model is None:
        raise ModelUnavailable("Object detection is not available yet.")
    height, width = image.shape[:2]
    with SLOTS["detector"].run_lock:
        results = model.predict(image, conf=config.YOLO_CONF, imgsz=config.YOLO_IMGSZ, verbose=False)
    objects = []
    for result in results:
        names = result.names
        for box in result.boxes:
            x1, y1, x2, y2 = (float(v) for v in box.xyxy[0].tolist())
            rect = [round(x1), round(y1), round(x2 - x1), round(y2 - y1)]
            objects.append(
                {
                    "label": str(names[int(box.cls[0])]),
                    "confidence": round(float(box.conf[0]), 3),
                    "box": rect,
                    "position": position(rect, width, height),
                }
            )
    objects.sort(key=lambda item: -item["confidence"])
    return objects[: config.YOLO_MAX_OBJECTS]


def _group_lines(words: list[dict]) -> list[dict]:
    """Merge EasyOCR word boxes into reading-order lines (top-to-bottom, left-to-right)."""
    words = sorted(words, key=lambda w: w["box"][1] + w["box"][3] / 2)
    lines: list[list[dict]] = []
    for word in words:
        cy = word["box"][1] + word["box"][3] / 2
        if lines:
            last = lines[-1]
            ref = sum(w["box"][1] + w["box"][3] / 2 for w in last) / len(last)
            avg_h = sum(w["box"][3] for w in last) / len(last)
            if abs(cy - ref) < 0.45 * max(avg_h, word["box"][3]):
                last.append(word)
                continue
        lines.append([word])
    merged = []
    for line in lines:
        line.sort(key=lambda w: w["box"][0])
        x1 = min(w["box"][0] for w in line)
        y1 = min(w["box"][1] for w in line)
        x2 = max(w["box"][0] + w["box"][2] for w in line)
        y2 = max(w["box"][1] + w["box"][3] for w in line)
        merged.append(
            {
                "value": " ".join(w["value"] for w in line),
                "confidence": round(sum(w["confidence"] for w in line) / len(line), 3),
                "box": [x1, y1, x2 - x1, y2 - y1],
            }
        )
    return merged


def read_text(image: np.ndarray) -> list[dict]:
    reader = SLOTS["ocr"].get(wait_s=60)
    if reader is None:
        raise ModelUnavailable("Text reading is not available yet.")
    height, width = image.shape[:2]
    scale = min(1.0, config.OCR_MAX_PX / max(height, width))
    work = cv2.resize(image, (round(width * scale), round(height * scale))) if scale < 1 else image
    with SLOTS["ocr"].run_lock:
        raw = reader.readtext(work, decoder="greedy", batch_size=4, canvas_size=config.OCR_MAX_PX, mag_ratio=1.0)
    words = []
    for points, value, confidence in raw:
        value = re.sub(r"\s+", " ", str(value)).strip()
        if len(value) < 2 or float(confidence) < config.OCR_MIN_CONF:
            continue
        xs = [float(p[0]) / scale for p in points]
        ys = [float(p[1]) / scale for p in points]
        words.append(
            {
                "value": value,
                "confidence": float(confidence),
                "box": [round(min(xs)), round(min(ys)), round(max(xs) - min(xs)), round(max(ys) - min(ys))],
            }
        )
    return _group_lines(words)


# Chosen by comparing four prompts on test photos: the shortest prompt gave the most
# accurate, least verbose answers from the 256M model and was also the fastest (~4 s on CPU).
_VLM_PROMPT = "What is in this image? Answer in one short sentence."

_PREFIXES = re.compile(
    r"^(?:(?:in|in front of)\s+)?(?:the|this)\s+(?:image|picture|photo|photograph|scene)"
    r"(?:\s*,?\s*(?:we\s+can\s+see|there\s+(?:is|are))|\s+(?:shows|depicts|features|contains|is of|captures|displays))\s+",
    re.IGNORECASE,
)


def clean_description(text: str) -> str:
    text = re.sub(r"\s+", " ", text or "").strip()
    text = re.sub(r"^(assistant|answer)\s*:\s*", "", text, flags=re.IGNORECASE)
    text = re.sub(r"^a photography of\s+", "", text, flags=re.IGNORECASE)
    text = _PREFIXES.sub("", text)
    if not text:
        return ""
    sentences = re.findall(r"[^.!?]+[.!?]?", text)
    kept = []
    for sentence in sentences:
        sentence = sentence.strip()
        if sentence and sentence.lower() not in (s.lower() for s in kept):
            kept.append(sentence)
        if len(kept) == 2:
            break
    text = " ".join(kept)
    if len(text) > 240:
        text = text[:240].rsplit(" ", 1)[0] + "."
    text = text[0].upper() + text[1:]
    return text if text[-1] in ".!?" else text + "."


def describe_with_vlm(image: np.ndarray) -> str:
    describer = SLOTS["vlm"].get()
    if describer is None:
        raise ModelUnavailable("The scene description model is not ready.")
    from PIL import Image

    rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
    pil = Image.fromarray(rgb)
    pil.thumbnail((config.VLM_IMAGE_PX, config.VLM_IMAGE_PX))
    with SLOTS["vlm"].run_lock:
        answer = describer.describe(pil, _VLM_PROMPT)
    return clean_description(answer)


def _with_article(label: str) -> str:
    return ("an " if label[0].lower() in "aeiou" else "a ") + label


def _plural(label: str, count: int) -> str:
    if count == 1:
        return _with_article(label)
    irregular = {"person": "people", "knife": "knives", "mouse": "mice", "sheep": "sheep", "bus": "buses", "bench": "benches", "couch": "couches", "glass": "glasses"}
    return f"{count} {irregular.get(label, label + 's')}"


def template_description(objects: list[dict]) -> str:
    """Grounded fallback built only from detections, used when the VLM is unavailable."""
    if not objects:
        return ""
    counts: dict[str, list[dict]] = {}
    for obj in objects:
        counts.setdefault(obj["label"], []).append(obj)
    parts = []
    for label, items in sorted(counts.items(), key=lambda kv: -len(kv[1]))[:3]:
        biggest = max(items, key=lambda o: o["box"][2] * o["box"][3])
        parts.append(f"{_plural(label, len(items))} {_phrase(biggest['position'])}")
    text = parts[0] if len(parts) == 1 else ", ".join(parts[:-1]) + " and " + parts[-1]
    return text[0].upper() + text[1:] + "."


# ---- Orchestration ------------------------------------------------------------------------


def analyze_image(data_url, tasks=None) -> dict:
    tasks = [t for t in (tasks or TASKS) if t in TASKS] or list(TASKS)
    timings: dict[str, int] = {}
    warnings: list[str] = []
    total_start = time.perf_counter()

    start = time.perf_counter()
    image = decode_image(data_url)
    height, width = image.shape[:2]
    timings["decode"] = _ms(start)

    objects: list[dict] = []
    if "objects" in tasks or "describe" in tasks:
        start = time.perf_counter()
        try:
            objects = detect_objects(image)
        except ModelUnavailable as exc:
            if tasks == ["objects"]:
                raise
            warnings.append(str(exc))
        timings["objects"] = _ms(start)

    # OCR and the VLM are independent and are the two slow stages, so they run in parallel.
    def run_text():
        started = time.perf_counter()
        try:
            return read_text(image), None, _ms(started)
        except ModelUnavailable as exc:
            return [], str(exc), _ms(started)

    def run_vlm():
        started = time.perf_counter()
        vlm = SLOTS["vlm"]
        if vlm.state == "loading":
            return "", "The scene model is still loading, so this summary is built from detections.", _ms(started)
        if vlm.state != "ready":
            return "", None, _ms(started)
        try:
            return describe_with_vlm(image), None, _ms(started)
        except Exception as exc:  # never fail the scan because of the description
            print(f"[pipeline] VLM failed: {type(exc).__name__}: {exc}")
            return "", None, _ms(started)

    futures = {}
    if "text" in tasks:
        futures["text"] = _POOL.submit(run_text)
    if "describe" in tasks:
        futures["describe"] = _POOL.submit(run_vlm)

    text: list[dict] = []
    if "text" in futures:
        text, warning, timings["text"] = futures["text"].result()
        if warning:
            warnings.append(warning)

    description, source, model_label = "", "none", None
    if "describe" in futures:
        description, warning, timings["describe"] = futures["describe"].result()
        if warning:
            warnings.append(warning)
        if description:
            source, model_label = "vlm", SLOTS["vlm"].label
        else:
            description = template_description(objects)
            source = "template" if description else "none"
        warnings.extend(image_quality(image))

    timings["total"] = _ms(total_start)
    return {
        "scan_id": uuid.uuid4().hex[:12],
        "tasks": tasks,
        "objects": objects,
        "text": text,
        "description": description,
        "description_source": source,
        "description_model": model_label,
        "frame": {"w": width, "h": height},
        "processing_ms": timings,
        "warnings": warnings,
    }
