# VitalVoice AI — PRD

## Problem Statement
Healthcare demo POC where doctors/nurses dictate patient vitals (height in ft/in, weight in lbs, temperature, BP, pulse, SpO₂, respiratory rate, name, age, gender). The system:
1. Captures voice via the browser microphone.
2. Converts speech → text in real time.
3. Extracts medical parameters using OpenAI (gpt-4o-mini via `OPENAI_API_KEY`) with regex fallback.
4. Auto-fills an editable patient vitals form with an "AI just did this" glow animation.
5. Generates per-vital clinical insights (normal / warning / critical).
6. Persists records to MongoDB and shows them in a history sidebar.

## Architecture
- **Frontend**: React 19 + Tailwind + framer-motion + sonner toasts. Web Speech API for live transcription.
- **Backend**: FastAPI + Motor (MongoDB) + OpenAI Python SDK (`OPENAI_API_KEY`, optional `OPENAI_MODEL`).
- **Database**: MongoDB collection `patient_records` (UUID primary key, ISO datetime string).

### API
- `GET /api/` — health
- `POST /api/vitals/extract` — `{ transcript }` → `{ vitals, insights, source: "llm"|"regex" }`
- `POST /api/records` — create record
- `GET /api/records` — list records (desc by createdAt)
- `GET /api/records/{id}` — single record
- `DELETE /api/records/{id}` — delete record

## User Personas
- **Doctor / Nurse on rounds**: hands busy, wants to dictate vitals while attending to the patient.
- **Hospital decision-maker**: evaluating a POC for voice-first EMR workflows.

## Core Requirements (Static)
- Voice capture with native browser permission prompt.
- Live transcript (interim + final results).
- AI extraction with explicit JSON schema, regex fallback if LLM fails.
- Editable form with auto-fill highlight.
- Clinical insights badges per vital.
- Patient history (save / load / delete).
- Premium clinical UI (bone white / forest green / terracotta — non-generic).

## Implemented (2026-05-17)
- Backend: full server.py with LLM + regex hybrid extraction, clinical insight rules, CRUD over MongoDB.
- Frontend: App.js with hero, recorder, transcript box, form, history, voice command hints.
- Components: `VoiceRecorder`, `TranscriptBox`, `VitalForm`, `PatientHistory`, `MicStatusBadge`, `VoiceCommandHints`.
- Mic permission flow: explicit `getUserMedia` call to surface the browser's native permission popup; live indicator badge in header reflects `granted / denied / prompt / unknown` states via Permissions API.
- **Voice commands** (auto-extract on trigger phrase): "extract" / "fill the form" / "auto fill" / "save record" / "clear form" / "stop recording". Command phrase is stripped from the transcript before action fires.
- "Run Demo" button pre-populates transcript and extracts.
- Backend tests: 10/10 passing (test_vitalvoice_backend.py).

## Backlog / Future
- P1: AI clinical summary paragraph (e.g., "Patient shows signs of mild hypertension and fever").
- P1: Multi-language voice (Hindi, Gujarati) via `recognition.lang` switch.
- P2: PDF export of patient record.
- P2: OCR support for BP machine display.
- P2: Bluetooth device integration (pulse oximeter, thermometer, BP cuff).
- P2: User accounts + role-based access.
- P2: Visual waveform from MediaRecorder (real amplitude bars instead of decorative).
