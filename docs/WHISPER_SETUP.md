# Local Whisper Setup (Optional Phase 2)

VitalVoice AI uses the browser **Web Speech API** by default ($0). For better offline transcription, enable **faster-whisper** on the backend.

## Requirements

- Python 3.10+
- ~500 MB disk for `base.en` model (first run downloads automatically)
- CPU works; GPU optional via `WHISPER_DEVICE=cuda`

## Install

```bash
cd backend
source .venv/bin/activate
pip install faster-whisper word2number
```

## Configure `backend/.env`

```env
WHISPER_ENABLED=true
WHISPER_MODEL=base.en
WHISPER_DEVICE=cpu
WHISPER_COMPUTE_TYPE=int8
EXTRACTION_MODE=regex
```

## API

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/transcribe/status` | `{ "enabled": true, "model": "base.en" }` |
| `POST` | `/api/transcribe` | Multipart `file` (webm/wav/mp3) → `{ "transcript", "source": "whisper" }` |

## Frontend

Set in `frontend/.env`:

```env
REACT_APP_WHISPER_ENABLED=true
```

Restart the React app. A **Use offline Whisper** toggle appears when the backend reports Whisper enabled.

## Flow

```text
Mic → MediaRecorder (browser) → POST /api/transcribe → transcript text
     → POST /api/vitals/extract (Pattern Engine v2, free)
```

## Docker (optional)

```dockerfile
FROM python:3.11-slim
RUN apt-get update && apt-get install -y ffmpeg && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY backend/requirements.txt .
RUN pip install -r requirements.txt
COPY backend/ .
ENV WHISPER_ENABLED=true WHISPER_MODEL=base.en
CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "8000"]
```

## Troubleshooting

- **503 Whisper disabled** — set `WHISPER_ENABLED=true` and restart uvicorn.
- **faster-whisper not installed** — `pip install faster-whisper`.
- **Slow first request** — model loads on first transcribe; subsequent calls are faster.
