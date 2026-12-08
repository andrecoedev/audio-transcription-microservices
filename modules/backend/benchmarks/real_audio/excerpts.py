"""Write side-by-side excerpts (AssemblyAI vs Whisper product policy) for human judgment."""
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from whisper_local import SR, WhisperModel, decode_audio  # noqa: E402

BENCH = Path(os.environ["BENCH_DIR"])  # private audio/results live outside the repo
WINDOWS = [("r1", 120), ("r2", 600), ("r2", 1500), ("r3", 900), ("r3", 3000)]
LENGTH = 45


def aai_window(words, start, end):
    lines, speaker = [], None
    for w in words:
        if start * 1000 <= w["start"] < end * 1000:
            if w.get("speaker") != speaker:
                speaker = w.get("speaker")
                lines.append(f"\n**{speaker}:**")
            lines.append(w["text"])
    return " ".join(lines).strip()


def main():
    model = WhisperModel("large-v3", device="cuda", compute_type="float16")
    out = ["# Trechos para avaliação humana (conteúdo privado; não versionar)\n"]
    for stem, start in WINDOWS:
        aai = json.loads((BENCH / f"{stem}.aai.json").read_text(encoding="utf-8"))
        audio = decode_audio(str(BENCH / "audio" / f"{stem}.wav"), SR)
        pcm = audio[start * SR:(start + LENGTH) * SR]
        segments, _ = model.transcribe(pcm, language="pt", beam_size=1, temperature=0.0,
                                       condition_on_previous_text=False, vad_filter=False)
        whisper = " ".join(s.text.strip() for s in segments)
        mm, ss = divmod(start, 60)
        out.append(f"## {stem} — {mm:02d}:{ss:02d} (+{LENGTH}s)\n")
        out.append("**AssemblyAI:**\n" + aai_window(aai["words"], start, start + LENGTH) + "\n")
        out.append("**Whisper (produto):**\n" + whisper + "\n")
    (BENCH / "TRECHOS.md").write_text("\n".join(out), encoding="utf-8")
    print("ok")


main()
