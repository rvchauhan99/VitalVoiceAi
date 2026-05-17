"""Optional offline speech-to-text."""

from transcription.whisper_service import is_whisper_enabled, transcribe_audio_file

__all__ = ["is_whisper_enabled", "transcribe_audio_file"]
