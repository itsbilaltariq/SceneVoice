"""Canned scenes for UI work without models (USE_MOCK=true). Not used in the real build."""

import copy
import random
import threading
import time
import uuid

SCENES = [
    {
        "objects": [
            {"label": "cup", "confidence": 0.92, "box": [300, 260, 120, 150]},
            {"label": "sink", "confidence": 0.84, "box": [560, 300, 300, 180]},
            {"label": "bottle", "confidence": 0.58, "box": [120, 200, 70, 220]},
        ],
        "text": [],
        "description": "A kitchen counter with a white cup next to the sink.",
    },
    {
        "objects": [
            {"label": "person", "confidence": 0.88, "box": [700, 180, 180, 380]},
        ],
        "text": [{"value": "EXIT", "confidence": 0.97, "box": [430, 70, 300, 120]}],
        "description": "A green exit sign above a wooden door, with a person walking nearby.",
    },
]

_lock = threading.Lock()
_index = 0


def model_status() -> dict:
    return {
        "detector": {"label": "Mock detector", "model": "mock", "state": "ready", "load_ms": 0, "error": None},
        "ocr": {"label": "Mock OCR", "model": "mock", "state": "ready", "load_ms": 0, "error": None},
        "vlm": {"label": "Mock VLM", "model": "mock", "state": "ready", "load_ms": 0, "error": None},
    }


def next_scene() -> dict:
    global _index
    time.sleep(random.uniform(0.6, 1.0))  # keeps the loading state visible in demos
    with _lock:
        scene = SCENES[_index % len(SCENES)]
        _index += 1
    result = copy.deepcopy(scene)
    result.update(
        {
            "scan_id": uuid.uuid4().hex[:12],
            "tasks": ["objects", "text", "describe"],
            "description_source": "mock",
            "description_model": "Mock",
            "frame": {"w": 1024, "h": 576},
            "processing_ms": {"objects": 120, "text": 300, "describe": 500, "total": 920},
            "warnings": [],
        }
    )
    return result
