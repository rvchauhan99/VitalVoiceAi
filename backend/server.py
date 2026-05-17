"""VitalVoice AI — Backend.

Provides:
- POST /api/vitals/extract  : extract vitals + clinical insights from transcript
- POST /api/records         : save a patient vitals record
- GET  /api/records         : list saved records
- GET  /api/records/{id}    : fetch single record
- DELETE /api/records/{id}  : delete record
- POST /api/transcribe      : optional local Whisper STT (WHISPER_ENABLED)
- GET  /api/transcribe/status
"""

import tempfile
from fastapi import FastAPI, APIRouter, HTTPException, File, UploadFile
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import re
import json
import logging
import uuid
from pathlib import Path
from typing import List, Optional, Literal
from datetime import datetime, timezone

from pydantic import BaseModel, Field, ConfigDict

from parsers.vitals_parser import extract_vitals_from_transcript
from transcription.whisper_service import is_whisper_enabled, transcribe_audio_file

# Load env
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

# Mongo
mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

# App
app = FastAPI(title="VitalVoice AI")
api = APIRouter(prefix="/api")

# Logging
logging.basicConfig(level=logging.INFO,
                    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger("vitalvoice")


# -------------------- Models --------------------
class Insight(BaseModel):
    field: str
    level: Literal["normal", "warning", "critical"]
    message: str


class ExtractedVitals(BaseModel):
    patientName: Optional[str] = None
    age: Optional[int] = None
    gender: Optional[Literal["male", "female", "other"]] = None
    heightFeet: Optional[int] = None
    heightInches: Optional[int] = None
    weightLbs: Optional[float] = None
    temperature: Optional[float] = None
    bloodPressure: Optional[str] = None
    pulse: Optional[int] = None
    respiratoryRate: Optional[int] = None
    spo2: Optional[int] = None
    notes: Optional[str] = None


class ExtractRequest(BaseModel):
    transcript: str


class ExtractResponse(BaseModel):
    vitals: ExtractedVitals
    insights: List[Insight] = []
    source: str  # "llm" or "regex"


class TranscribeResponse(BaseModel):
    transcript: str
    source: str = "whisper"


class WhisperStatusResponse(BaseModel):
    enabled: bool
    model: Optional[str] = None


class PatientRecord(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    patientName: Optional[str] = None
    age: Optional[int] = None
    gender: Optional[str] = None
    heightFeet: Optional[int] = None
    heightInches: Optional[int] = None
    weightLbs: Optional[float] = None
    temperature: Optional[float] = None
    bloodPressure: Optional[str] = None
    pulse: Optional[int] = None
    respiratoryRate: Optional[int] = None
    spo2: Optional[int] = None
    notes: Optional[str] = None
    transcript: Optional[str] = None
    insights: List[Insight] = []
    createdAt: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class PatientRecordCreate(BaseModel):
    patientName: Optional[str] = None
    age: Optional[int] = None
    gender: Optional[str] = None
    heightFeet: Optional[int] = None
    heightInches: Optional[int] = None
    weightLbs: Optional[float] = None
    temperature: Optional[float] = None
    bloodPressure: Optional[str] = None
    pulse: Optional[int] = None
    respiratoryRate: Optional[int] = None
    spo2: Optional[int] = None
    notes: Optional[str] = None
    transcript: Optional[str] = None
    insights: List[Insight] = []


# -------------------- Pattern extraction (free) --------------------
def regex_extract(transcript: str) -> ExtractedVitals:
    """Enhanced pattern engine v2 — no OpenAI required."""
    data = extract_vitals_from_transcript(transcript)
    return ExtractedVitals(**data)


def _extraction_mode() -> str:
    """auto | regex | llm — regex forces free path even if API key is set."""
    return os.environ.get("EXTRACTION_MODE", "auto").strip().lower()


def compute_insights(v: ExtractedVitals) -> List[Insight]:
    insights: List[Insight] = []

    # Temperature (assume °F)
    if v.temperature is not None:
        if v.temperature >= 100.4:
            insights.append(Insight(field="temperature", level="critical",
                                    message=f"Fever detected ({v.temperature}°F)"))
        elif v.temperature >= 99.1:
            insights.append(Insight(field="temperature", level="warning",
                                    message=f"Slightly elevated ({v.temperature}°F)"))
        elif v.temperature < 95:
            insights.append(Insight(field="temperature", level="critical",
                                    message=f"Hypothermia risk ({v.temperature}°F)"))
        else:
            insights.append(Insight(field="temperature", level="normal",
                                    message="Within normal range"))

    # BP
    if v.bloodPressure and "/" in v.bloodPressure:
        try:
            sys_, dia = [int(x) for x in v.bloodPressure.split("/")[:2]]
            if sys_ >= 140 or dia >= 90:
                insights.append(Insight(field="bloodPressure", level="critical",
                                        message="Hypertensive range"))
            elif sys_ >= 130 or dia >= 80:
                insights.append(Insight(field="bloodPressure", level="warning",
                                        message="Elevated blood pressure"))
            elif sys_ < 90 or dia < 60:
                insights.append(Insight(field="bloodPressure", level="warning",
                                        message="Low blood pressure"))
            else:
                insights.append(Insight(field="bloodPressure", level="normal",
                                        message="Normal blood pressure"))
        except ValueError:
            pass

    # Pulse
    if v.pulse is not None:
        if v.pulse > 100:
            insights.append(Insight(field="pulse", level="warning",
                                    message="Tachycardia (>100 bpm)"))
        elif v.pulse < 60:
            insights.append(Insight(field="pulse", level="warning",
                                    message="Bradycardia (<60 bpm)"))
        else:
            insights.append(Insight(field="pulse", level="normal",
                                    message="Normal heart rate"))

    # SpO2
    if v.spo2 is not None:
        if v.spo2 < 90:
            insights.append(Insight(field="spo2", level="critical",
                                    message="Severe hypoxemia"))
        elif v.spo2 < 95:
            insights.append(Insight(field="spo2", level="warning",
                                    message="Low oxygen saturation"))
        else:
            insights.append(Insight(field="spo2", level="normal",
                                    message="Normal SpO2"))

    # Resp rate
    if v.respiratoryRate is not None:
        if v.respiratoryRate > 20:
            insights.append(Insight(field="respiratoryRate", level="warning",
                                    message="Tachypnea"))
        elif v.respiratoryRate < 12:
            insights.append(Insight(field="respiratoryRate", level="warning",
                                    message="Bradypnea"))
        else:
            insights.append(Insight(field="respiratoryRate", level="normal",
                                    message="Normal respiratory rate"))

    # BMI (when height and weight present)
    if (
        v.heightFeet is not None
        and v.heightInches is not None
        and v.weightLbs is not None
    ):
        height_in = v.heightFeet * 12 + v.heightInches
        if height_in > 0:
            bmi = (v.weightLbs / (height_in ** 2)) * 703
            if bmi >= 30:
                insights.append(Insight(
                    field="weightLbs", level="critical",
                    message=f"Obesity (BMI {bmi:.1f})",
                ))
            elif bmi >= 25:
                insights.append(Insight(
                    field="weightLbs", level="warning",
                    message=f"Overweight (BMI {bmi:.1f})",
                ))
            elif bmi < 17:
                insights.append(Insight(
                    field="weightLbs", level="critical",
                    message=f"Underweight (BMI {bmi:.1f})",
                ))
            elif bmi < 18.5:
                insights.append(Insight(
                    field="weightLbs", level="warning",
                    message=f"Underweight (BMI {bmi:.1f})",
                ))
            else:
                insights.append(Insight(
                    field="weightLbs", level="normal",
                    message=f"Healthy BMI ({bmi:.1f})",
                ))

    return insights


# -------------------- LLM Extraction --------------------
LLM_SYSTEM = """You are a medical data extraction assistant for a hospital voice-input demo.
Your single task: read a doctor's spoken transcript and extract patient vitals into a strict JSON object.

Return ONLY valid JSON (no markdown, no commentary) with this exact schema:
{
  "patientName": string | null,
  "age": integer | null,
  "gender": "male" | "female" | "other" | null,
  "heightFeet": integer | null,     // feet part of height
  "heightInches": integer | null,   // inches part (0-11)
  "weightLbs": number | null,       // body weight in pounds
  "temperature": number | null,     // in Fahrenheit
  "bloodPressure": string | null,   // "<sys>/<dia>" e.g. "120/80"
  "pulse": integer | null,          // bpm
  "respiratoryRate": integer | null,// breaths per minute
  "spo2": integer | null,           // percentage (0-100)
  "notes": string | null            // any extra clinical context the doctor mentioned
}

Rules:
- Use null when a field is not present in the transcript.
- Normalize phrases like "140 by 90" -> "140/90".
- Normalize height like "5 foot 10" or "5'10" -> heightFeet 5, heightInches 10.
- Normalize weight like "180 pounds" or "180 lbs" -> weightLbs 180.
- Convert "ninety four percent" -> 94.
- Do not invent values."""


async def llm_extract(transcript: str) -> Optional[ExtractedVitals]:
    api_key = os.environ.get("OPENAI_API_KEY")
    if not api_key:
        return None
    try:
        from openai import AsyncOpenAI

        model = os.environ.get("OPENAI_MODEL", "gpt-4o-mini")
        client = AsyncOpenAI(api_key=api_key)
        user_prompt = (
            f"Transcript:\n\"\"\"\n{transcript}\n\"\"\"\n\nReturn the JSON object now."
        )
        response = await client.chat.completions.create(
            model=model,
            messages=[
                {"role": "system", "content": LLM_SYSTEM},
                {"role": "user", "content": user_prompt},
            ],
            response_format={"type": "json_object"},
            temperature=0,
        )
        raw = response.choices[0].message.content
        if not raw:
            return None
        text = raw.strip()

        # Strip code fences if any
        if text.startswith("```"):
            text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text, flags=re.IGNORECASE).strip()

        data = json.loads(text)
        return ExtractedVitals(**data)
    except Exception as e:
        logger.warning("LLM extraction failed, falling back to regex: %s", e)
        return None


# -------------------- Routes --------------------
@api.get("/")
async def root():
    return {"app": "VitalVoice AI", "status": "ok"}


@api.post("/vitals/extract", response_model=ExtractResponse)
async def extract_vitals(req: ExtractRequest):
    transcript = (req.transcript or "").strip()
    if not transcript:
        raise HTTPException(status_code=400, detail="Transcript is empty")

    mode = _extraction_mode()
    rx = regex_extract(transcript)

    if mode == "regex":
        vitals = rx
        source = "regex"
    elif mode == "llm":
        vitals = await llm_extract(transcript)
        if vitals is None:
            vitals = rx
            source = "regex"
        else:
            merged = vitals.model_dump()
            for k, val in rx.model_dump().items():
                if merged.get(k) in (None, "") and val not in (None, ""):
                    merged[k] = val
            vitals = ExtractedVitals(**merged)
            source = "llm"
    else:
        # auto: use LLM only when key is configured
        vitals = await llm_extract(transcript)
        if vitals is not None:
            merged = vitals.model_dump()
            for k, val in rx.model_dump().items():
                if merged.get(k) in (None, "") and val not in (None, ""):
                    merged[k] = val
            vitals = ExtractedVitals(**merged)
            source = "llm"
        else:
            vitals = rx
            source = "regex"

    insights = compute_insights(vitals)
    return ExtractResponse(vitals=vitals, insights=insights, source=source)


@api.get("/transcribe/status", response_model=WhisperStatusResponse)
async def transcribe_status():
    model = os.environ.get("WHISPER_MODEL", "base.en") if is_whisper_enabled() else None
    return WhisperStatusResponse(enabled=is_whisper_enabled(), model=model)


@api.post("/transcribe", response_model=TranscribeResponse)
async def transcribe_audio(file: UploadFile = File(...)):
    if not is_whisper_enabled():
        raise HTTPException(
            status_code=503,
            detail="Whisper is disabled. Set WHISPER_ENABLED=true and install faster-whisper.",
        )
    suffix = Path(file.filename or "audio.webm").suffix or ".webm"
    try:
        contents = await file.read()
        if not contents:
            raise HTTPException(status_code=400, detail="Empty audio file")
        with tempfile.NamedTemporaryFile(delete=True, suffix=suffix) as tmp:
            tmp.write(contents)
            tmp.flush()
            text = transcribe_audio_file(tmp.name)
    except RuntimeError as e:
        raise HTTPException(status_code=503, detail=str(e)) from e
    except Exception as e:
        logger.exception("Whisper transcription failed")
        raise HTTPException(status_code=500, detail="Transcription failed") from e

    if not text:
        raise HTTPException(status_code=400, detail="No speech detected in audio")
    return TranscribeResponse(transcript=text, source="whisper")


@api.post("/records", response_model=PatientRecord)
async def create_record(payload: PatientRecordCreate):
    record = PatientRecord(**payload.model_dump())
    doc = record.model_dump()
    doc["createdAt"] = doc["createdAt"].isoformat()
    await db.patient_records.insert_one(doc)
    return record


@api.get("/records", response_model=List[PatientRecord])
async def list_records():
    items = await db.patient_records.find({}, {"_id": 0}).sort("createdAt", -1).to_list(500)
    for it in items:
        if isinstance(it.get("createdAt"), str):
            try:
                it["createdAt"] = datetime.fromisoformat(it["createdAt"])
            except ValueError:
                it["createdAt"] = datetime.now(timezone.utc)
    return items


@api.get("/records/{record_id}", response_model=PatientRecord)
async def get_record(record_id: str):
    item = await db.patient_records.find_one({"id": record_id}, {"_id": 0})
    if not item:
        raise HTTPException(status_code=404, detail="Record not found")
    if isinstance(item.get("createdAt"), str):
        try:
            item["createdAt"] = datetime.fromisoformat(item["createdAt"])
        except ValueError:
            item["createdAt"] = datetime.now(timezone.utc)
    return item


@api.delete("/records/{record_id}")
async def delete_record(record_id: str):
    res = await db.patient_records.delete_one({"id": record_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Record not found")
    return {"deleted": True, "id": record_id}


app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
