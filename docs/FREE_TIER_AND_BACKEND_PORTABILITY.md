# VitalVoice AI — Solution Overview

Short reference: **current stack**, **two extraction modes** (free vs AI), and **any-backend** support.

---

## Current solution

| Layer | Technology |
|-------|------------|
| UI | React (`frontend/src/App.js`) |
| Voice → text | Browser **Web Speech API** (`frontend/src/services/speechService.js`) |
| Text → vitals | **FastAPI** (`backend/server.py`) — see modes below |
| Insights | Rule engine in Python (`compute_insights`) — **always local, no AI** |
| Storage | MongoDB (`patient_records`) |

```text
Mic → Browser (speech-to-text) → POST /api/vitals/extract → Form + insights → POST /api/records → MongoDB
```

**Config:** `REACT_APP_BACKEND_URL` (frontend) · `MONGO_URL`, `DB_NAME`, `CORS_ORIGINS` (backend) · `OPENAI_API_KEY` optional.

---

## Two supported extraction modes

Both are **built in**. Same UI and API; backend picks the engine automatically.

| | **Free (default)** | **AI (optional)** |
|---|-------------------|-------------------|
| **When** | No `OPENAI_API_KEY`, or LLM fails | Key set and call succeeds |
| **Engine** | Pattern Engine v2 (`parsers/` + spoken numbers) | OpenAI `gpt-4o-mini` + pattern merge for gaps |
| **API `source`** | `"regex"` | `"llm"` |
| **UI label** | Pattern Engine v2 | AI Engine · Online |
| **Token cost** | **$0** | ~fractions of a cent per extract |
| **Best for** | Clear dictation, demos, cost-sensitive POC | Messy, varied natural language |

**Voice never uses OpenAI** — only the browser transcribes. OpenAI is used only on **Extract**, and only if configured.

**Insights (fever, BP, SpO₂ badges)** — same rule engine in **both** modes; no tokens.

---

## Free mode — what runs

1. **Web Speech API** — live transcript in browser (Chrome/Edge, HTTPS).
2. **`extract_vitals_from_transcript`** (Pattern Engine v2) — normalization, spoken numbers, expanded regex (BP, temp, pulse, SpO₂, RR, demographics).
3. **`compute_insights(vitals)`** — normal / warning / critical badges.
4. **MongoDB CRUD** — save, list, load, delete records.

Set `EXTRACTION_MODE=regex` (and leave `OPENAI_API_KEY` empty) in `backend/.env` → full demo still works (Run Demo, extract, save, history).

Optional: `WHISPER_ENABLED=true` + `REACT_APP_WHISPER_ENABLED=true` for offline STT — see [WHISPER_SETUP.md](./WHISPER_SETUP.md).

---

## AI mode — what changes

- Set `OPENAI_API_KEY` (+ optional `OPENAI_MODEL`, default `gpt-4o-mini`).
- One OpenAI call per **Extract**; result merged with regex for missing fields.
- UI shows **AI Engine** and `source: "llm"`.

Disable anytime by removing the key → back to free mode with no code changes.

---

## Backend portability

**Python is not required.** The React app only calls REST JSON APIs.

Point `REACT_APP_BACKEND_URL` at **any server** that implements:

| Method | Path |
|--------|------|
| `GET` | `/api/` |
| `POST` | `/api/vitals/extract` — body: `{ "transcript": "..." }` |
| `POST` | `/api/records` |
| `GET` | `/api/records` |
| `GET` | `/api/records/{id}` |
| `DELETE` | `/api/records/{id}` |

**Extract response shape:**

```json
{
  "vitals": { "patientName": "...", "age": 54, "temperature": 101, "bloodPressure": "140/90", "..." : null },
  "insights": [{ "field": "temperature", "level": "critical", "message": "..." }],
  "source": "regex"
}
```

- `source`: `"regex"` or `"llm"`.
- `insights[].level`: `"normal"` | `"warning"` | `"critical"`.
- Enable **CORS** for your frontend origin.

**Free path on any backend:** port `regex_extract` + `compute_insights` logic (or your own parser) → return `source: "regex"`. **No AI tokens required.**

**Optional AI on any backend:** call OpenAI (or another LLM) in extract only if a key is configured — same contract.

| Client can swap | Keep |
|-----------------|------|
| FastAPI → Express, Java, Go, .NET | API paths + JSON shapes |
| MongoDB → Postgres, SQL, FHIR | Records API behavior |
| — | React UI (or rebuild against same API) |
| Browser STT → cloud STT later | Something that produces `transcript` text |

---

## Client one-liners

- **“Do we need paid AI?”** — No. Free mode is fully supported; AI is optional.
- **“Our backend is Node, not Python?”** — Fine. Implement the same REST API; point the frontend at it.
- **“What costs money?”** — Only optional OpenAI per extract + hosting/DB; speech and regex are $0.

---

## Key files

| Topic | File |
|-------|------|
| Pattern Engine v2 | `backend/parsers/` |
| Routes + insights | `backend/server.py` |
| Optional Whisper | `backend/transcription/whisper_service.py` |
| Web Speech | `frontend/src/services/speechService.js` |
| API calls + engine label | `frontend/src/App.js` |
| Env | `backend/.env.example`, `frontend/.env.example` |

**More detail:** [CLIENT_QUESTIONNAIRE.md](./CLIENT_QUESTIONNAIRE.md)
