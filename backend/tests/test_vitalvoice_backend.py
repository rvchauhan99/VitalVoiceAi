"""VitalVoice AI backend regression tests."""
import os
import time
import requests
import pytest

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://demo-solution-1.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

DEMO_TRANSCRIPT = (
    "Patient John Doe, age 54, male. Height 5 feet 10, weight 180 pounds. "
    "Temperature 101 fever. Blood pressure 140 by 90. Pulse 96. "
    "Oxygen saturation 94 percent. Respiratory rate 22."
)


@pytest.fixture(scope="session")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


# -------------------- Health --------------------
def test_root(session):
    r = session.get(f"{API}/")
    assert r.status_code == 200
    data = r.json()
    assert data.get("app") == "VitalVoice AI"
    assert data.get("status") == "ok"


# -------------------- Extract --------------------
def test_extract_full_transcript(session):
    r = session.post(f"{API}/vitals/extract", json={"transcript": DEMO_TRANSCRIPT})
    assert r.status_code == 200, r.text
    data = r.json()
    assert "vitals" in data and "insights" in data and "source" in data
    v = data["vitals"]
    assert v.get("patientName") and "John" in v["patientName"]
    assert v.get("age") == 54
    assert v.get("gender") == "male"
    assert v.get("heightFeet") == 5
    assert v.get("heightInches") == 10
    assert float(v.get("weightLbs")) == pytest.approx(180.0, abs=1.0)
    assert float(v.get("temperature")) == pytest.approx(101.0, abs=0.5)
    assert v.get("bloodPressure") == "140/90"
    assert v.get("pulse") == 96
    assert v.get("spo2") == 94
    assert v.get("respiratoryRate") == 22
    assert isinstance(data["insights"], list) and len(data["insights"]) > 0
    # Source is ideally 'llm' but regex is also acceptable
    assert data["source"] in ("llm", "regex")
    print(f"Extract source: {data['source']}")


def test_extract_empty_returns_400(session):
    r = session.post(f"{API}/vitals/extract", json={"transcript": "  "})
    assert r.status_code == 400


def test_extract_partial_bp_only(session):
    r = session.post(f"{API}/vitals/extract", json={"transcript": "Blood pressure 130 over 85."})
    assert r.status_code == 200
    data = r.json()
    assert data["vitals"].get("bloodPressure") == "130/85"


# -------------------- Records CRUD --------------------
@pytest.fixture
def created_record(session):
    payload = {
        "patientName": "TEST_Jane Doe",
        "age": 30,
        "gender": "female",
        "heightFeet": 5,
        "heightInches": 6,
        "weightLbs": 142.0,
        "temperature": 98.6,
        "bloodPressure": "120/80",
        "pulse": 70,
        "spo2": 98,
        "respiratoryRate": 16,
        "notes": "test record",
        "transcript": "test",
        "insights": [],
    }
    r = session.post(f"{API}/records", json=payload)
    assert r.status_code == 200, r.text
    rec = r.json()
    yield rec
    # cleanup
    session.delete(f"{API}/records/{rec['id']}")


def test_create_record(session, created_record):
    assert "id" in created_record and len(created_record["id"]) > 0
    assert "createdAt" in created_record
    assert created_record["patientName"] == "TEST_Jane Doe"
    assert "_id" not in created_record


def test_get_record_by_id(session, created_record):
    rid = created_record["id"]
    r = session.get(f"{API}/records/{rid}")
    assert r.status_code == 200
    data = r.json()
    assert data["id"] == rid
    assert data["patientName"] == "TEST_Jane Doe"
    assert "_id" not in data


def test_get_record_unknown(session):
    r = session.get(f"{API}/records/non-existent-id-xyz")
    assert r.status_code == 404


def test_list_records_sorted_desc(session):
    # Create two records with small gap
    p1 = {"patientName": "TEST_A", "pulse": 70}
    r1 = session.post(f"{API}/records", json=p1).json()
    time.sleep(0.05)
    p2 = {"patientName": "TEST_B", "pulse": 80}
    r2 = session.post(f"{API}/records", json=p2).json()

    try:
        r = session.get(f"{API}/records")
        assert r.status_code == 200
        items = r.json()
        assert isinstance(items, list)
        for it in items:
            assert "_id" not in it
        # Find positions
        ids = [it["id"] for it in items]
        assert r2["id"] in ids and r1["id"] in ids
        assert ids.index(r2["id"]) < ids.index(r1["id"]), "Records not sorted desc by createdAt"
    finally:
        session.delete(f"{API}/records/{r1['id']}")
        session.delete(f"{API}/records/{r2['id']}")


def test_delete_record(session):
    payload = {"patientName": "TEST_Delete", "pulse": 70}
    rec = session.post(f"{API}/records", json=payload).json()
    rid = rec["id"]

    r = session.delete(f"{API}/records/{rid}")
    assert r.status_code == 200
    assert r.json().get("deleted") is True

    r2 = session.get(f"{API}/records/{rid}")
    assert r2.status_code == 404


def test_delete_unknown_record(session):
    r = session.delete(f"{API}/records/non-existent-xyz")
    assert r.status_code == 404
