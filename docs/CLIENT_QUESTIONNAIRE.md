# VitalVoice AI — Client Prep Questionnaire

Use this document to **learn the project** and **answer client questions** confidently.  
Each section has **questions you might get** and **reference answers** based on the actual codebase.

**How to study:** Read Part 1–3 first (big picture), then Part 4–6 (technical depth), then Part 7 (demo script). Quiz yourself by covering the answers.

**See also:** [FREE_TIER_AND_BACKEND_PORTABILITY.md](./FREE_TIER_AND_BACKEND_PORTABILITY.md) — short overview: free vs AI modes, current stack, any backend.

---

## Part 1 — Elevator pitch (30 seconds)

| # | Client might ask | Your answer |
|---|------------------|-------------|
| 1.1 | What is VitalVoice AI? | A **proof-of-concept (POC)** web app where clinicians **dictate patient vitals** (name, age, gender, temperature, BP, pulse, SpO₂, respiratory rate). Speech becomes text in the browser, then **AI or pattern matching** fills a form and shows **clinical insight badges** (normal / warning / critical). Records save to **MongoDB** and appear in a **history sidebar**. |
| 1.2 | Who is it for? | **Doctors and nurses on rounds** (hands busy) and **hospital decision-makers** evaluating voice-first EMR workflows. |
| 1.3 | Is this production-ready? | **No — it is explicitly a POC/demo.** No login, no HIPAA certification, no EMR integration. It shows the **workflow and UX**, not a regulated clinical system. |
| 1.4 | What problem does it solve? | Reduces **manual typing** of vitals at the bedside. Demonstrates **voice → structured data → clinical flags → storage** in one screen. |
| 1.5 | What makes it “AI”? | Optional **OpenAI (gpt-4o-mini)** parses free-form speech into structured JSON. If the API key is missing or the call fails, **regex rules** extract vitals instead. The UI shows which engine ran (`llm` vs `regex`). |

---

## Part 2 — Project structure (folders & files)

| # | Question | Answer |
|---|----------|--------|
| 2.1 | What’s in the repo root? | `backend/` (API), `frontend/` (React UI), `memory/PRD.md` (product spec), `design_guidelines.json` (colors/fonts), `docs/` (this file). |
| 2.2 | What does the backend contain? | **`backend/server.py`** — entire FastAPI app: models, extraction, insights, MongoDB CRUD, CORS. **`backend/requirements.txt`** — Python deps. **`backend/.env.example`** — env template. **`backend/tests/test_vitalvoice_backend.py`** — API tests. |
| 2.3 | What does the frontend contain? | **`frontend/src/App.js`** — main screen, speech, API calls, voice commands. **`frontend/src/components/`** — `VoiceRecorder`, `VitalForm`, `PatientHistory`, plus many `ui/` shadcn-style primitives. **`frontend/src/services/speechService.js`** — Web Speech API + mic permission. **`frontend/.env.example`** — `REACT_APP_BACKEND_URL`. |
| 2.4 | Is there a mobile app? | **No.** Browser-only responsive web app. |
| 2.5 | Monorepo or separate services? | **Two separate apps:** React frontend talks to FastAPI over HTTP. They deploy independently (e.g. Vercel + Render). |

---

## Part 3 — End-to-end user flow

| # | Question | Answer |
|---|----------|--------|
| 3.1 | Walk me through a typical session. | 1) User opens app → 2) taps mic or says **"start"** → 3) dictates vitals (live transcript) → 4) says **"done"** or clicks **Extract Vitals** → 5) backend returns structured fields + insights → 6) form auto-fills (highlighted fields) → 7) user edits if needed → 8) **Save Record** → 9) record appears in **History** (load/delete). |
| 3.2 | What does “Run Demo” do? | Injects a fixed sample transcript (John Doe, fever, hypertensive BP, etc.) and runs extraction automatically — **no microphone needed**. Best for presentations. |
| 3.3 | Can users type instead of speak? | **Yes.** The transcript box is editable; extraction uses whatever text is in that box. |
| 3.4 | What are the voice commands? | **`start`** — turn on mic / begin capturing. **`done`** — stop capturing and extract. **`stop`** — stop recording. **`reset`** — clear form + transcript. (Defined in `App.js`.) |
| 3.5 | What’s the difference between “recording” and “capturing”? | **Recording** = mic/Web Speech is on. **Capturing** = transcript text is being appended (between start and done). Mic can be on in “standby” without appending until user says **start** again. |
| 3.6 | What vitals are captured? | Patient name, age, gender, temperature (°F), blood pressure (sys/dia), pulse (bpm), SpO₂ (%), respiratory rate, clinical notes. |
| 3.7 | What are “insights”? | Rule-based messages per vital: e.g. fever ≥100.4°F → **critical**, BP ≥140/90 → **critical**, SpO₂ &lt;90 → **critical**. Shown as badges on the form. **Not** a full diagnosis — threshold alerts for demo. |

---

## Part 4 — Architecture & data

| # | Question | Answer |
|---|----------|--------|
| 4.1 | Draw the architecture. | **Browser** (React + Web Speech API) → **HTTPS** → **FastAPI backend** → **MongoDB Atlas** (`patient_records` collection). Optional: **OpenAI API** for extraction only (transcript sent from backend, not stored by OpenAI in your code beyond their policy). |
| 4.2 | What API endpoints exist? | `GET /api/` — health. `POST /api/vitals/extract` — `{ transcript }` → vitals + insights + source. `POST /api/records` — create. `GET /api/records` — list (newest first, max 500). `GET /api/records/{id}` — one record. `DELETE /api/records/{id}` — delete. |
| 4.3 | What’s stored in MongoDB? | Documents in collection **`patient_records`**: UUID `id`, vitals fields, `transcript`, `insights` array, `createdAt` (ISO string in DB). No MongoDB `_id` returned to client (excluded in queries). |
| 4.4 | How is a record ID generated? | **UUID v4** on the server when creating a record (`PatientRecord` model). |
| 4.5 | Is there authentication? | **No.** Anyone with the URL can read/write/delete records in this POC. |
| 4.6 | How does CORS work? | Backend reads `CORS_ORIGINS` env (comma-separated frontend URLs). Defaults to `*` if unset. |
| 4.7 | What env vars does the backend need? | `MONGO_URL`, `DB_NAME`, `CORS_ORIGINS`, optional `OPENAI_API_KEY`, optional `OPENAI_MODEL` (default `gpt-4o-mini`). |
| 4.8 | What env vars does the frontend need? | `REACT_APP_BACKEND_URL` (e.g. `https://your-api.onrender.com`) — baked in at **build** time for Create React App. |

---

## Part 5 — AI & extraction (deep dive)

| # | Question | Answer |
|---|----------|--------|
| 5.1 | How does extraction work? | 1) If `OPENAI_API_KEY` is set → call **gpt-4o-mini** with a strict JSON schema system prompt. 2) If LLM succeeds → **merge** with regex for any fields the LLM missed. 3) If no key or LLM fails → **regex only**. 4) Run **`compute_insights()`** on the result. Return `source: "llm"` or `"regex"`. |
| 5.2 | Where does speech-to-text happen? | **In the browser** via the **Web Speech API** (`SpeechRecognition` / `webkitSpeechRecognition`), English `en-US`, continuous + interim results. **Not** sent to OpenAI for transcription. |
| 5.3 | Does OpenAI hear the audio? | **No.** Only the **text transcript** is sent to your backend, then optionally to OpenAI for structuring. |
| 5.4 | What if OpenAI is down or expensive? | App still works with **regex fallback**; accuracy drops on messy natural language. Demo can run **without** an OpenAI key. |
| 5.5 | Can the LLM invent vitals? | Prompt says **“Do not invent values.”** Still possible with any LLM — POC should not be used for real clinical decisions without validation. |
| 5.6 | Temperature unit? | Assumed **Fahrenheit** in insights (e.g. fever at 100.4°F). LLM prompt also specifies °F. |
| 5.7 | Example regex capabilities? | BP: `140 by 90` → `140/90`. Temp after “temperature/temp/fever”. Pulse after “pulse/heart rate”. SpO₂ after “spo2/oxygen/saturation”. Age: `54 years old` or `age 54`. Gender: male/female keywords. Name: heuristic after “patient name” / “name is”. |
| 5.8 | What insights thresholds are used? | **Temp:** ≥100.4 critical, ≥99.1 warning, &lt;95 critical. **BP:** ≥140/90 critical, ≥130/80 warning, &lt;90/60 low warning. **Pulse:** &gt;100 or &lt;60 warning. **SpO₂:** &lt;90 critical, &lt;95 warning. **RR:** &gt;20 or &lt;12 warning. (See `compute_insights` in `server.py`.) |

---

## Part 6 — Frontend & UX

| # | Question | Answer |
|---|----------|--------|
| 6.1 | What framework is the UI? | **React 19** + **Create React App** (with **CRACO**), **Tailwind CSS**, **framer-motion** animations, **sonner** toasts, **axios** for HTTP, **lucide-react** icons. |
| 6.2 | Why CRACO? | Extends CRA webpack config (e.g. health-check plugin under `frontend/plugins/`). |
| 6.3 | What is the design language? | **Organic/clinical premium:** bone white `#FAF9F6`, forest green `#1E3932`, sage `#8A9A86`, terracotta accent `#C05A44`. Fonts: Outfit (display), Manrope (body), JetBrains Mono (data). See `design_guidelines.json`. |
| 6.4 | How does auto-fill highlight work? | Fields filled by extraction go into a `Set` called `autoFilled`; `VitalForm` animates/glows those inputs until the user edits them. |
| 6.5 | Which browsers work for voice? | **Chrome and Edge** recommended (Web Speech API). Safari/Firefox support is limited or inconsistent. **HTTPS required** for microphone in production. |
| 6.6 | How is mic permission handled? | `getUserMedia` first to trigger the browser prompt, then Web Speech API. Badge shows granted / denied / prompt / listening. |
| 6.7 | Is the waveform real audio analysis? | **No** — decorative SVG animation in `VoiceRecorder`; real amplitude bars are on the **backlog** (PRD). |

---

## Part 7 — Security, compliance & privacy

| # | Question | Answer (be honest) |
|---|----------|-------------------|
| 7.1 | Is it HIPAA compliant? | **No.** POC has no BAA, encryption-at-rest policy, audit logs, access control, or PHI handling procedures. |
| 7.2 | Should we use real patient data? | **No for demos.** Use fictional names (e.g. John Doe demo). |
| 7.3 | Where is data stored? | **MongoDB Atlas** (region depends on your cluster setup). Transcripts are stored with records if the user saves. |
| 7.4 | Who can see the data? | Anyone with API access in this POC — **no roles**. |
| 7.5 | Is data encrypted in transit? | **Yes, if** you deploy frontend and API on **HTTPS** (Vercel/Render default). |
| 7.6 | API keys safety? | `OPENAI_API_KEY` lives **only on the server** (backend `.env`), never in the React bundle. |

---

## Part 8 — Testing, quality & limitations

| # | Question | Answer |
|---|----------|--------|
| 8.1 | Are there automated tests? | **Yes — backend:** `backend/tests/test_vitalvoice_backend.py` (health, extract, CRUD, delete). PRD states **10/10 passing**. Tests hit a configurable `BASE_URL` (env `REACT_APP_BACKEND_URL` in test file — naming is historical). |
| 8.2 | Frontend tests? | No dedicated frontend test suite in repo; UI uses `data-testid` attributes for automation. |
| 8.3 | Known limitations? | No auth, no multi-tenant, no EMR/FHIR, English-only speech, browser-dependent STT, no offline mode, decorative waveform, insight rules are simplistic, free hosting cold-starts. |
| 8.4 | What’s on the roadmap (PRD backlog)? | P1: AI clinical **summary paragraph**; multi-language (Hindi, Gujarati). P2: PDF export, OCR for devices, Bluetooth vitals devices, user accounts + RBAC, real waveform. |
| 8.5 | What was explicitly built (as of PRD date)? | Full backend extraction + insights + CRUD; full frontend flow; voice commands; Run Demo; mic permission UX; backend tests. |

---

## Part 9 — Deployment & operations

| # | Question | Answer |
|---|----------|--------|
| 9.1 | How do you run locally? | **Backend:** `cd backend`, copy `.env.example` → `.env`, `pip install -r requirements.txt`, `uvicorn server:app --reload --port 8000`. **Frontend:** `cd frontend`, copy `.env.example` → `.env`, `yarn install`, `yarn start` (port 3000). **MongoDB** local or Atlas. |
| 9.2 | Free cloud demo stack? | **MongoDB Atlas M0** + **Render** (API) + **Vercel** (frontend). Set `CORS_ORIGINS` to frontend URL; `REACT_APP_BACKEND_URL` to API URL. |
| 9.3 | Why is the first API call slow on free tier? | Render free instances **sleep** after inactivity (~30–60s wake time). Warm up `/api/` before the demo. |
| 9.4 | How do you start the production server? | `uvicorn server:app --host 0.0.0.0 --port $PORT` (Render sets `PORT`). |

---

## Part 10 — Client “tough questions” cheat sheet

| # | Tough question | Strong answer |
|---|----------------|---------------|
| 10.1 | How accurate is the voice recognition? | Depends on the **browser’s Web Speech engine**, not our backend. In quiet environments with Chrome, it’s good for demos. Production would likely use **cloud STT** (Deepgram, Azure, AWS Transcribe Medical) for accuracy and compliance. |
| 10.2 | How accurate is vital extraction? | With **OpenAI**, natural phrasing works well; **regex** handles structured phrases. We **merge** LLM + regex to reduce gaps. For production, we’d add validation rules, unit normalization, and clinician confirmation before commit. |
| 10.3 | Can this integrate with Epic / Cerner? | **Not in the POC.** Next step would be **FHIR Observation** resources or HL7 interfaces — out of scope for this demo but feasible as a phase 2. |
| 10.4 | What would production require? | Auth (SSO), RBAC, audit logging, HIPAA BAA, encrypted DB, rate limiting, proper STT, human-in-the-loop confirmation, EMR integration, penetration testing, clinical validation. |
| 10.5 | Why MongoDB? | Fast POC document store for flexible vitals + transcript + insights JSON. Could move to Postgres + JSONB or FHIR server later. |
| 10.6 | Why FastAPI? | Async-friendly, automatic OpenAPI docs at `/docs`, Pydantic validation, small codebase for demos. |
| 10.7 | Cost to run the demo? | **~$0** on free tiers (Atlas + Render + Vercel). **OpenAI** usage is pay-per-call if enabled. |
| 10.8 | Who owns the IP / code? | *[You fill in: your company / client / joint — based on your contract.]* |
| 10.9 | How long to build production v1? | *[Estimate based on scope: typically weeks–months depending on EMR, compliance, and STT choice.]* |
| 10.10 | What’s the differentiation vs typing in the EMR? | **Speed and hands-free** at bedside, **immediate clinical flags**, and a **modern voice-first UX** — this POC proves the interaction model before EMR investment. |

---

## Part 11 — Demo script (5 minutes)

1. **Open app** — point out “Voice-First Clinical Intake · POC” in header.  
2. **Run Demo** — show transcript populating, form auto-fill, insight badges (fever, hypertensive BP, etc.).  
3. **Edit one field** — show highlight clears on manual edit (human in the loop).  
4. **Save Record** — show History sidebar with timestamp.  
5. **Click record** — reload into form; **delete** to show CRUD.  
6. **Optional live mic** — say the sample phrase from hero card; say **"done"** to extract.  
7. **Engine badge** — explain “AI Engine” vs “Pattern Engine” in header.  
8. **Close with scope** — “This is workflow validation; production needs auth, EMR, compliance, and medical-grade STT.”

**Sample phrase to dictate:**  
*"Patient John Doe, age 54, male. Temperature 101 fever. Blood pressure 140 by 90. Pulse 96. Oxygen 94 percent. Respiratory rate 22."*

---

## Part 12 — Self-quiz (cover answers, then check)

1. Name all API routes and HTTP methods.  
2. What collection name in MongoDB?  
3. What happens if `OPENAI_API_KEY` is empty?  
4. List the four voice commands.  
5. What fields does `ExtractedVitals` include?  
6. At what SpO₂ does the app show **critical**?  
7. What file contains insight threshold logic?  
8. What env var connects frontend to backend?  
9. Where does speech-to-text run?  
10. Is this HIPAA compliant?  

<details>
<summary>Click to reveal quiz answers</summary>

1. `GET /api/`, `POST /api/vitals/extract`, `POST /api/records`, `GET /api/records`, `GET /api/records/{id}`, `DELETE /api/records/{id}`  
2. `patient_records`  
3. Regex-only extraction; `source` is `"regex"`  
4. start, done, stop, reset  
5. patientName, age, gender, temperature, bloodPressure, pulse, respiratoryRate, spo2, notes  
6. Below 90%  
7. `backend/server.py` → `compute_insights()`  
8. `REACT_APP_BACKEND_URL`  
9. Browser (Web Speech API)  
10. No  

</details>

---

## Part 13 — Glossary

| Term | Meaning in this project |
|------|-------------------------|
| POC | Proof of concept — demo, not production |
| STT | Speech-to-text (browser Web Speech API) |
| NLU / extraction | Turning transcript text into structured vitals |
| LLM | OpenAI chat model used for JSON extraction |
| Regex fallback | Pattern-based parser when LLM unavailable |
| Insight | Rule-based normal/warning/critical badge on a vital |
| Web Speech API | Browser built-in speech recognition |
| Motor | Async MongoDB driver for Python |
| CORS | Cross-origin rules so frontend can call API |

---

## Part 14 — Files to open before a client call

| If they ask about… | Open this file |
|--------------------|----------------|
| APIs & business logic | `backend/server.py` |
| Product scope & backlog | `memory/PRD.md` |
| UI flow & voice commands | `frontend/src/App.js` |
| Microphone / speech | `frontend/src/services/speechService.js` |
| Form & insights UI | `frontend/src/components/VitalForm.jsx` |
| History sidebar | `frontend/src/components/PatientHistory.jsx` |
| Colors & branding | `design_guidelines.json` |
| Tests | `backend/tests/test_vitalvoice_backend.py` |

---

*Document generated from codebase review. Update this file when you add auth, EMR, or change APIs.*
