"""SceneVoice backend.

Run from the backend folder:
    .venv\\Scripts\\activate
    uvicorn main:app --port 8000

Endpoints
    GET  /health    service + per-model status (used by the UI status indicators)
    POST /analyze   {image: data-URL, tasks?: ["objects","text","describe"]}
    POST /feedback  {scan_id, helpful}  usability rating from the UI
    GET  /stats     response-time and feedback summary for the evaluation
"""

from __future__ import annotations

import json
import os
import statistics
import threading
import time
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Literal, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

import config
import mock

if not config.USE_MOCK:
    import models
    import pipeline

STARTED = time.time()
_log_lock = threading.Lock()


@asynccontextmanager
async def lifespan(app: FastAPI):
    config.LOG_DIR.mkdir(parents=True, exist_ok=True)
    if config.USE_MOCK:
        print("[startup] mock mode: returning canned scenes")
    elif config.PRELOAD_MODELS:
        print("[startup] loading models in the background (detector -> OCR -> VLM)")
        models.preload_in_background()
    yield


app = FastAPI(title="SceneVoice backend", version="2.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1|\[::1\])(:\d+)?",
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


class AnalyzeRequest(BaseModel):
    image: Optional[str] = Field(None, description="JPEG/PNG data URL from the browser")
    tasks: Optional[list[Literal["objects", "text", "describe"]]] = None


class FeedbackRequest(BaseModel):
    scan_id: str = Field(..., max_length=64)
    helpful: bool
    comment: Optional[str] = Field(None, max_length=500)


def _append_log(name: str, record: dict) -> None:
    record = {"ts": datetime.now(timezone.utc).isoformat(timespec="seconds"), **record}
    with _log_lock:
        with open(config.LOG_DIR / name, "a", encoding="utf-8") as handle:
            handle.write(json.dumps(record) + "\n")


def _read_log(name: str) -> list[dict]:
    path = config.LOG_DIR / name
    if not path.exists():
        return []
    rows = []
    with open(path, encoding="utf-8") as handle:
        for line in handle:
            try:
                rows.append(json.loads(line))
            except json.JSONDecodeError:
                continue
    return rows


def _memory_mb() -> Optional[int]:
    try:
        import psutil

        return int(psutil.Process(os.getpid()).memory_info().rss / (1024 * 1024))
    except Exception:
        return None


@app.get("/")
def root():
    return {"service": "SceneVoice backend", "docs": "/docs", "health": "/health", "stats": "/stats"}


@app.get("/health")
def health():
    base = {"status": "ok", "uptime_s": int(time.time() - STARTED), "device": "cpu", "memory_mb": _memory_mb()}
    if config.USE_MOCK:
        return {**base, "mode": "mock", "models": mock.model_status()}
    return {**base, "mode": "pipeline", "models": models.status()}


@app.post("/analyze")
def analyze(request: Optional[AnalyzeRequest] = None):
    request = request or AnalyzeRequest()
    if config.USE_MOCK:
        result = mock.next_scene()
    else:
        try:
            result = pipeline.analyze_image(request.image, request.tasks)
        except pipeline.ImageError as error:
            raise HTTPException(status_code=400, detail=str(error))
        except pipeline.ModelUnavailable as error:
            raise HTTPException(status_code=503, detail=f"{error} Please try again in a few seconds.")
    if result.get("tasks") != ["objects"]:  # live-mode polling is not logged
        _append_log(
            "scans.jsonl",
            {
                "scan_id": result["scan_id"],
                "tasks": result.get("tasks"),
                "objects": [o["label"] for o in result["objects"]],
                "text_lines": len(result["text"]),
                "description_source": result["description_source"],
                "processing_ms": result["processing_ms"],
            },
        )
    return result


@app.post("/feedback")
def feedback(request: FeedbackRequest):
    _append_log("feedback.jsonl", request.model_dump())
    return {"ok": True}


def _summary(values: list[int]) -> Optional[dict]:
    if not values:
        return None
    ordered = sorted(values)
    p95 = ordered[min(len(ordered) - 1, round(0.95 * (len(ordered) - 1)))]
    return {"mean": round(statistics.fmean(values)), "median": round(statistics.median(values)), "p95": p95}


@app.get("/stats")
def stats():
    scans = _read_log("scans.jsonl")
    ratings: dict[str, bool] = {}
    for row in _read_log("feedback.jsonl"):
        ratings[row.get("scan_id")] = bool(row.get("helpful"))  # last rating per scan wins
    stages = {}
    for stage in ("objects", "text", "describe", "total"):
        stages[stage] = _summary([s["processing_ms"][stage] for s in scans if stage in s.get("processing_ms", {})])
    sources: dict[str, int] = {}
    for s in scans:
        sources[s.get("description_source", "none")] = sources.get(s.get("description_source", "none"), 0) + 1
    helpful = sum(ratings.values())
    return {
        "scans": len(scans),
        "processing_ms": stages,
        "description_sources": sources,
        "feedback": {
            "rated": len(ratings),
            "helpful": helpful,
            "helpful_rate": round(helpful / len(ratings), 3) if ratings else None,
        },
    }
