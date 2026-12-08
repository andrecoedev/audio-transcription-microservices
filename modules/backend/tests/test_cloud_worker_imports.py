"""The cloud Worker image has no ML stack: its job paths must never import it."""

import subprocess
import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]

SCRIPT = r"""
import importlib.abc
import os
import sys

BLOCKED = {"torch", "torchaudio", "faster_whisper", "ctranslate2", "pyannote", "librosa"}


class BlockML(importlib.abc.MetaPathFinder):
    def find_spec(self, name, path=None, target=None):
        if name.split(".")[0] in BLOCKED:
            raise ImportError(f"ML module imported in cloud worker path: {name}")
        return None


sys.meta_path.insert(0, BlockML())
os.environ.update({"APP_ENV": "test", "SECRET_KEY": "x" * 43, "DATABASE_URL": "sqlite:///:memory:",
                   "AAI_API_KEY": "test-placeholder", "SETTINGS_ENV_FILE": os.devnull})

from src.workers import meeting_intelligence_worker, transcription_worker  # noqa: E402
from src.services.processing_engines import _default_factories  # noqa: E402

assert set(_default_factories({"assemblyai"})) == {"assemblyai"}
from src.services import intelligence_provider, groq_intelligence, meeting_minutes  # noqa: E402,F401
print("cloud-ok")
"""


def test_cloud_worker_paths_do_not_import_ml_stack():
    result = subprocess.run([sys.executable, "-c", SCRIPT], cwd=BACKEND_ROOT,
                            capture_output=True, text=True, timeout=120)
    assert result.returncode == 0, result.stderr[-2000:]
    assert "cloud-ok" in result.stdout
