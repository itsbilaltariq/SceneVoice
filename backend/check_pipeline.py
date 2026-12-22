"""Run the real pipeline on image files and print the results and timings.

Usage (from the backend folder, with the venv active):
    python check_pipeline.py path\\to\\photo1.jpg path\\to\\photo2.jpg
"""

import base64
import json
import mimetypes
import sys
import time
from pathlib import Path

import models
import pipeline


def to_data_url(path: Path) -> str:
    mime = mimetypes.guess_type(path.name)[0] or "image/jpeg"
    return f"data:{mime};base64," + base64.b64encode(path.read_bytes()).decode("ascii")


def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__)
        return 1
    started = time.perf_counter()
    for slot in models.SLOTS.values():
        slot.load()
    print(f"models loaded in {time.perf_counter() - started:.1f} s")
    print(json.dumps(models.status(), indent=2))
    for name in sys.argv[1:]:
        path = Path(name)
        result = pipeline.analyze_image(to_data_url(path))
        print(f"\n=== {path.name} ===")
        print("description:", result["description"], f"({result['description_source']})")
        print("objects:", [(o["label"], o["confidence"]) for o in result["objects"]])
        print("text:", [t["value"] for t in result["text"]])
        print("warnings:", result["warnings"])
        print("timings ms:", result["processing_ms"])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
