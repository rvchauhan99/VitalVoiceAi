"""Local Whisper transcription via faster-whisper (optional dependency)."""

import logging
import os
from typing import Optional

logger = logging.getLogger("vitalvoice.whisper")

_model = None


def is_whisper_enabled() -> bool:
    return os.environ.get("WHISPER_ENABLED", "false").strip().lower() in (
        "1",
        "true",
        "yes",
        "on",
    )


def _get_model():
    global _model
    if _model is not None:
        return _model
    try:
        from faster_whisper import WhisperModel
    except ImportError as exc:
        raise RuntimeError(
            "faster-whisper is not installed. Run: pip install faster-whisper"
        ) from exc

    model_name = os.environ.get("WHISPER_MODEL", "base.en")
    device = os.environ.get("WHISPER_DEVICE", "cpu")
    compute_type = os.environ.get("WHISPER_COMPUTE_TYPE", "int8")
    logger.info("Loading Whisper model %s on %s", model_name, device)
    _model = WhisperModel(model_name, device=device, compute_type=compute_type)
    return _model


def transcribe_audio_file(path: str, *, language: Optional[str] = None) -> str:
    """Transcribe an audio file path; returns plain text."""
    if not is_whisper_enabled():
        raise RuntimeError("Whisper is disabled. Set WHISPER_ENABLED=true in .env")

    model = _get_model()
    lang = language or os.environ.get("WHISPER_LANGUAGE", "en")
    segments, _info = model.transcribe(path, language=lang, vad_filter=True)
    parts = [seg.text.strip() for seg in segments if seg.text.strip()]
    return " ".join(parts).strip()
