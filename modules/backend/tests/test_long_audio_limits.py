import pytest
from pydantic import ValidationError

from src.config import AUDIO_SECONDS_CAP, UPLOAD_MB_CAP, Settings
from src.routers.admin_settings import LimitsInput
from src.services.beta_settings import BetaPolicy


def test_defaults_allow_three_hour_meetings():
    defaults = Settings(_env_file=None, SECRET_KEY="x" * 43)
    assert defaults.AAI_MAX_AUDIO_SECONDS == 3 * 3600
    assert defaults.PUBLIC_MAX_AUDIO_SECONDS == 3 * 3600
    assert defaults.PUBLIC_MAX_UPLOAD_MB == 1024
    assert BetaPolicy().max_audio_seconds == 3 * 3600


@pytest.mark.parametrize("field,value", [
    ("AAI_MAX_AUDIO_SECONDS", AUDIO_SECONDS_CAP + 1),
    ("PUBLIC_MAX_AUDIO_SECONDS", AUDIO_SECONDS_CAP + 1),
    ("PUBLIC_MAX_UPLOAD_MB", UPLOAD_MB_CAP + 1),
])
def test_technical_caps_are_enforced(field, value):
    with pytest.raises(ValidationError):
        Settings(_env_file=None, SECRET_KEY="x" * 43, **{field: value})


def test_admin_limits_accept_long_files_up_to_cap():
    assert LimitsInput(version=1, max_audio_seconds=AUDIO_SECONDS_CAP).max_audio_seconds == AUDIO_SECONDS_CAP
    with pytest.raises(ValidationError):
        LimitsInput(version=1, max_audio_seconds=AUDIO_SECONDS_CAP + 1)
