"""Compare engines without a human reference: disagreement, repetition and speed."""
import json
import os
import re
import unicodedata
from collections import Counter
from pathlib import Path

import jiwer

BENCH = Path(os.environ["BENCH_DIR"])  # private audio/results live outside the repo
AAI_USD_PER_HOUR = 0.23  # universal-3-5-pro + speaker labels, docs/assemblyai.md / pricing page


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFC", text.lower())
    text = re.sub(r"[^\w\s]", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def repeated_ngram_share(words: list[str], n: int = 6) -> float:
    """Share of 6-grams that appear 3+ times: a cheap hallucination/loop signal."""
    grams = [" ".join(words[i:i + n]) for i in range(len(words) - n + 1)]
    if not grams:
        return 0.0
    counts = Counter(grams)
    return sum(c for c in counts.values() if c >= 3) / len(grams)


def main():
    rows = []
    for aai_file in sorted(BENCH.glob("r*.aai.json")):
        stem = aai_file.name.split(".")[0]
        aai = json.loads(aai_file.read_text(encoding="utf-8"))
        minutes = aai["audio_duration"] / 60
        ref = normalize(aai["text"])
        speakers = len({u["speaker"] for u in aai.get("utterances") or []})
        engines = {"assemblyai": {"text": aai["text"], "wall_seconds": aai["_wall_seconds"]}}
        for policy in ("product", "proposed"):
            path = BENCH / f"{stem}.{policy}.json"
            if path.exists():
                engines[f"whisper_{policy}"] = json.loads(path.read_text(encoding="utf-8"))
        for name, data in engines.items():
            hyp = normalize(data["text"])
            words = hyp.split()
            rows.append({
                "audio": stem, "minutes": round(minutes, 1), "speakers_aai": speakers, "engine": name,
                "words_per_min": round(len(words) / minutes),
                "disagreement_vs_aai_pct": None if name == "assemblyai" else round(100 * jiwer.wer(ref, hyp), 1),
                "repeated_6gram_pct": round(100 * repeated_ngram_share(words), 1),
                "wall_seconds": round(data["wall_seconds"]),
                "rtf": round(data["wall_seconds"] / aai["audio_duration"], 3),
                "usd": round(minutes / 60 * AAI_USD_PER_HOUR, 3) if name == "assemblyai" else 0,
            })
    (BENCH / "results.json").write_text(json.dumps(rows, indent=1), encoding="utf-8")
    header = list(rows[0])
    print(" | ".join(header))
    for row in rows:
        print(" | ".join(str(row[k]) for k in header))


main()
