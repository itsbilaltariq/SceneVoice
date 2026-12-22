# SceneVoice

Real-time scene understanding and audio description for visually impaired users.
HCI & Computer Graphics, BSCS-14 C: Nadeem Mushtaq, Muhammad Bilal Tariq, Monis Ahmad.

Point a camera (or choose a photo) and SceneVoice **detects objects** (YOLO11n), **reads printed
text** (EasyOCR) and **describes the scene** (SmolVLM-256M from Hugging Face), then speaks the
result with the browser's Web Speech API. Everything runs locally on a CPU-only laptop with
less than 8 GB of RAM (about 1.6 GB used with all three models loaded).

## Run it

**Backend** (first run downloads ~0.6 GB of models, later starts take ~30 s):

```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt
uvicorn main:app --port 8000
```

**Frontend**:

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:3000 in Chrome or Edge (needed for voice commands).

## How it works

| Stage | Model | Typical time (i7-8665U CPU) |
| --- | --- | --- |
| Objects | Ultralytics YOLO11n | 0.2 s |
| Text | EasyOCR (English) | 3–7 s |
| Description | HuggingFaceTB/SmolVLM-256M-Instruct | 4–7 s |

Text reading and description run in parallel, so a full scan takes about 7–11 s.
Models load in the background at startup; the header shows "Warming up" until they are ready.
If the description model is unavailable, a grounded summary is built from the detections.

## Interaction design

- **Three ways to act:** big touch targets, keyboard shortcuts (Space describe, R read text,
  A repeat, P pause, S stop, L live mode, O detail level, V voice command, ? help) and voice
  commands ("describe", "read text", "repeat", "stop", "live on").
- **Spatial language:** objects are reported as "on your left, close to you" instead of
  coordinates; the most important information (the gist) is spoken first.
- **Live mode:** checks the camera every 2–5 s and only speaks when something *new* appears.
- **Feedback channels:** speech, short sound cues, vibration, an ARIA live region for screen
  readers, and image-quality tips ("The image is very dark…").
- **Accessibility settings:** Midnight / Daylight / High-contrast themes, three text sizes,
  reduce motion, voice and speaking speed, screen-reader mode, Atkinson Hyperlegible typeface.
- **Error recovery:** every failure (camera blocked, backend offline, model loading) has a
  plain-language message and a next step.

## Evaluation data

Each scan and each "Was this helpful?" rating is appended to `backend/logs/`.
`GET http://localhost:8000/stats` summarises response times (mean, median, p95 per stage),
description sources and the helpful rate, for the evaluation section of the report.
`python check_pipeline.py photo.jpg` runs the pipeline on files from the command line.

SceneVoice is an information aid, not a mobility aid.
