"""Run faster-whisper large-v3 on the benchmark WAVs with the product policy and a proposed one."""
import json
import os
import site
import sys
import time
from pathlib import Path

for sp in site.getsitepackages():
    for sub in ("nvidia/cublas/bin", "nvidia/cudnn/bin"):
        dll_dir = Path(sp) / sub
        if dll_dir.exists():
            os.add_dll_directory(str(dll_dir))
            os.environ["PATH"] = str(dll_dir) + os.pathsep + os.environ["PATH"]

import wave  # noqa: E402

import numpy as np  # noqa: E402
from faster_whisper import WhisperModel  # noqa: E402


def decode_audio(path, sampling_rate):
    with wave.open(path) as w:
        assert w.getframerate() == sampling_rate and w.getnchannels() == 1
        return np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768.0

BENCH = Path(os.environ["BENCH_DIR"])  # private audio/results live outside the repo
SR = 16000
WINDOW = 300


def run_product(model, audio):
    texts = []
    for start in range(0, len(audio), WINDOW * SR):
        pcm = audio[start:start + WINDOW * SR]
        if not pcm.any():
            continue
        segments, _ = model.transcribe(pcm, language="pt", beam_size=1, temperature=0.0,
                                       condition_on_previous_text=False, vad_filter=False)
        texts.extend(s.text.strip() for s in segments)
    return " ".join(texts)


def run_proposed(model, audio):
    segments, _ = model.transcribe(audio, language="pt", beam_size=1, temperature=0.0,
                                   condition_on_previous_text=True, vad_filter=True)
    return " ".join(s.text.strip() for s in segments)


def main():
    model = WhisperModel("large-v3", device="cuda", compute_type="float16")
    policies = {"product": run_product, "proposed": run_proposed}
    for wav in sorted((BENCH / "audio").glob("r*.wav")):
        audio = decode_audio(str(wav), sampling_rate=SR)
        duration = len(audio) / SR
        for name, run in policies.items():
            out = BENCH / f"{wav.stem}.{name}.json"
            if out.exists():
                continue
            started = time.perf_counter()
            text = run(model, audio)
            seconds = time.perf_counter() - started
            out.write_text(json.dumps({"text": text, "audio_seconds": duration,
                                       "wall_seconds": seconds}, ensure_ascii=False), encoding="utf-8")
            print(wav.name, name, f"audio={duration:.0f}s wall={seconds:.0f}s rtf={seconds / duration:.3f}", flush=True)


if __name__ == "__main__":
    sys.exit(main())
