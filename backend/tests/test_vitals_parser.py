"""Unit tests for free vitals parser (no HTTP, no OpenAI)."""

import pytest

from parsers.vitals_parser import extract_vitals_from_transcript

DEMO_TRANSCRIPT = (
    "Patient John Doe, age 54, male. Height 5 feet 10, weight 180 pounds. "
    "Temperature 101 fever. Blood pressure 140 by 90. Pulse 96. "
    "Oxygen saturation 94 percent. Respiratory rate 22."
)


@pytest.fixture
def demo():
    return extract_vitals_from_transcript(DEMO_TRANSCRIPT)


def test_blueprint_demo_all_fields(demo):
    assert "John" in (demo.get("patientName") or "")
    assert demo["age"] == 54
    assert demo["gender"] == "male"
    assert demo["heightFeet"] == 5
    assert demo["heightInches"] == 10
    assert demo["weightLbs"] == pytest.approx(180.0, abs=1.0)
    assert demo["temperature"] == pytest.approx(101.0, abs=0.5)
    assert demo["bloodPressure"] == "140/90"
    assert demo["pulse"] == 96
    assert demo["spo2"] == 94
    assert demo["respiratoryRate"] == 22


def test_spoken_numbers_mixed():
    v = extract_vitals_from_transcript(
        "101 fever, BP 140 over 90, pulse ninety six, spo2 ninety four percent"
    )
    assert v["temperature"] == pytest.approx(101.0)
    assert v["bloodPressure"] == "140/90"
    assert v["pulse"] == 96
    assert v["spo2"] == 94


def test_spoken_temp_and_pulse():
    v = extract_vitals_from_transcript(
        "temp is one hundred one, heart rate ninety six, o2 sat 94"
    )
    assert v["temperature"] == pytest.approx(101.0)
    assert v["pulse"] == 96
    assert v["spo2"] == 94


def test_suffix_bpm_and_respirations():
    v = extract_vitals_from_transcript("96 bpm, 22 respirations")
    assert v["pulse"] == 96
    assert v["respiratoryRate"] == 22
    assert v["temperature"] is None


def test_reverse_fever_without_temperature_word():
    v = extract_vitals_from_transcript("101 fever")
    assert v["temperature"] == pytest.approx(101.0)


def test_bp_only():
    v = extract_vitals_from_transcript("Blood pressure 130 over 85.")
    assert v["bloodPressure"] == "130/85"
    assert v["pulse"] is None


def test_bp_slash_form():
    v = extract_vitals_from_transcript("BP 120/80")
    assert v["bloodPressure"] == "120/80"


def test_standard_digit_phrases():
    v = extract_vitals_from_transcript(
        "Temperature 101 fever. Blood pressure 140 by 90. Pulse 96. "
        "Oxygen saturation 94 percent. Respiratory rate 22."
    )
    assert v["temperature"] == 101.0
    assert v["bloodPressure"] == "140/90"
    assert v["pulse"] == 96
    assert v["spo2"] == 94
    assert v["respiratoryRate"] == 22


def test_weight_lb_shorthand():
    v = extract_vitals_from_transcript("weight 175 lb")
    assert v["weightLbs"] == pytest.approx(175.0)


def test_height_ft_in():
    v = extract_vitals_from_transcript("height 5 ft 10 in")
    assert v["heightFeet"] == 5
    assert v["heightInches"] == 10


def test_empty_transcript_fields_none():
    v = extract_vitals_from_transcript("")
    assert v["bloodPressure"] is None
    assert v["pulse"] is None


def test_no_false_bp_from_unrelated_numbers():
    v = extract_vitals_from_transcript("pulse 72 and spo2 98")
    assert v["bloodPressure"] is None
    assert v["pulse"] == 72
    assert v["spo2"] == 98


def test_regex_extract_wrapper():
    from server import regex_extract  # noqa: WPS433 — integration with FastAPI module

    v = regex_extract(DEMO_TRANSCRIPT)
    assert v.bloodPressure == "140/90"
    assert v.pulse == 96
    assert v.spo2 == 94
