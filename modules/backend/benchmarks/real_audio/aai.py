"""Transcribe the benchmark WAVs with AssemblyAI using the product's settings."""
import json
import os
import sys
import time
from pathlib import Path

import requests

ENV_FILE = Path(__file__).resolve().parents[2] / ".env"
BENCH = Path(os.environ["BENCH_DIR"])  # private audio/results live outside the repo
BASE = "https://api.assemblyai.com"
MODEL = "universal-3-5-pro"


def read_key() -> str:
    for line in ENV_FILE.read_text(encoding="utf-8").splitlines():
        if line.startswith("AAI_API_KEY="):
            return line.split("=", 1)[1].strip().strip('"').strip("'")
    sys.exit("AAI_API_KEY not found")


def transcribe(wav: Path, headers: dict) -> dict:
    with wav.open("rb") as f:
        upload = requests.post(f"{BASE}/v2/upload", headers=headers, data=f, timeout=600)
    upload.raise_for_status()
    body = {"audio_url": upload.json()["upload_url"], "speech_models": [MODEL],
            "language_code": "pt", "speaker_labels": True}
    started = time.time()
    job = requests.post(f"{BASE}/v2/transcript", headers=headers, json=body, timeout=60)
    if job.status_code >= 400:
        sys.exit(f"{wav.name}: HTTP {job.status_code} {job.text[:300]}")
    tid = job.json()["id"]
    while True:
        time.sleep(5)
        result = requests.get(f"{BASE}/v2/transcript/{tid}", headers=headers, timeout=60).json()
        if result["status"] in {"completed", "error"}:
            result["_wall_seconds"] = round(time.time() - started, 1)
            return result


def main():
    headers = {"authorization": read_key()}
    for wav in sorted((BENCH / "audio").glob("r*.wav")):
        out = BENCH / f"{wav.stem}.aai.json"
        if out.exists():
            continue
        result = transcribe(wav, headers)
        out.write_text(json.dumps(result, ensure_ascii=False), encoding="utf-8")
        print(wav.name, result["status"], result.get("audio_duration"), "s audio,",
              result["_wall_seconds"], "s wall", result.get("error") or "")


main()
