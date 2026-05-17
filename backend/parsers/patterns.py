"""Regex patterns for vitals extraction (prefix, suffix, reverse)."""

import re
from typing import List, Pattern

_NUM = r"(\d{1,3}(?:\.\d+)?)"

# Keyword groups for scoring
BP_KEYWORDS: List[Pattern] = [
    re.compile(p, re.I)
    for p in (
        r"\bbp\b",
        r"\bblood\s*pressure\b",
        r"\bpressure\b",
        r"\bhypertension\b",
    )
]

TEMP_KEYWORDS: List[Pattern] = [
    re.compile(p, re.I)
    for p in (r"\btemp(?:erature)?\b", r"\bfever\b", r"\bdegrees?\b", r"\bfahrenheit\b")
]

PULSE_KEYWORDS: List[Pattern] = [
    re.compile(p, re.I)
    for p in (r"\bpulse\b", r"\bheart\s*rate\b", r"\bhr\b", r"\bbpm\b")
]

SPO2_KEYWORDS: List[Pattern] = [
    re.compile(p, re.I)
    for p in (
        r"\bspo2\b",
        r"\bo2\s*sat\b",
        r"\boxygen\b",
        r"\bsaturation\b",
        r"\bsat\b",
    )
]

RR_KEYWORDS: List[Pattern] = [
    re.compile(p, re.I)
    for p in (
        r"\brespiratory\s*rate\b",
        r"\bresp(?:iratory)?\s*rate\b",
        r"\bbreathing\s*rate\b",
        r"\brespirations?\b",
        r"\bbreaths?\s*per\s*minute\b",
        r"\brr\b",
    )
]

# Blood pressure: 120/80, 120 over 90, 120 by 90; optional bp label nearby
BP_PATTERN = re.compile(
    r"(\d{2,3})\s*(?:over|/)\s*(\d{2,3})(?:\s*mmhg)?",
    re.I,
)

# Temperature: prefix and reverse (101 fever, 101 degrees, 101 f)
TEMP_PREFIX = re.compile(
    rf"(?:temperature|temp|fever)\s*(?:is|of|at)?\s*{_NUM}",
    re.I,
)
TEMP_SUFFIX = re.compile(
    rf"{_NUM}\s*(?:degrees?|fahrenheit|f)\b|{_NUM}\s*fever\b",
    re.I,
)
TEMP_REVERSE = re.compile(
    rf"{_NUM}\s*(?:degrees?|fahrenheit|f)\b",
    re.I,
)

# Pulse: prefix, suffix bpm, reverse
PULSE_PREFIX = re.compile(
    rf"(?:pulse|heart\s*rate|hr)\s*(?:is|of|at)?\s*{_NUM}",
    re.I,
)
PULSE_SUFFIX = re.compile(rf"{_NUM}\s*bpm\b", re.I)
PULSE_REVERSE = re.compile(rf"{_NUM}\s*(?:pulse|bpm)\b", re.I)

# SpO2
SPO2_PREFIX = re.compile(
    rf"(?:spo2|o2\s*sat|oxygen\s*saturation|oxygen|saturation|sat)\s*(?:is|of|at)?\s*{_NUM}",
    re.I,
)
SPO2_SUFFIX = re.compile(rf"{_NUM}\s*(?:percent|%)\b", re.I)
SPO2_REVERSE = re.compile(rf"{_NUM}\s*(?:spo2|o2)\b", re.I)

# Respiratory rate
RR_PREFIX = re.compile(
    rf"(?:respiratory\s*rate|resp\s*rate|breathing\s*rate|rr)\s*(?:is|of|at)?\s*{_NUM}",
    re.I,
)
RR_SUFFIX = re.compile(rf"{_NUM}\s*(?:respirations?|breaths?(?:\s*per\s*minute)?)\b", re.I)
RR_REVERSE = re.compile(rf"{_NUM}\s*(?:resp(?:iratory)?|breaths?)\b", re.I)

# Demographics
AGE_PATTERN = re.compile(
    r"age\s*(?:is|of)?\s*(\d{1,3})|(\d{1,3})\s*(?:years?\s*old|yo)\b",
    re.I,
)
GENDER_MALE = re.compile(r"\b(male|man|gentleman)\b", re.I)
GENDER_FEMALE = re.compile(r"\b(female|woman|lady)\b", re.I)

HEIGHT_PATTERN = re.compile(
    r"(?:(?:height|ht)\s*(?:is|of)?\s*)?(\d)\s*(?:'|ft|foot|feet)\s*(\d{1,2})(?:\s*(?:in|inches?))?",
    re.I,
)
HEIGHT_PATTERN_ALT = re.compile(
    r"(?:height|ht)\s*(?:is|of)?\s*(\d)\s*(?:ft|feet|foot)\s*(\d{1,2})",
    re.I,
)

WEIGHT_PATTERN = re.compile(
    rf"(?:weight|wt)\s*(?:is|of)?\s*{_NUM}\s*(?:lbs?|pounds?)?"
    rf"|{_NUM}\s*(?:lbs?|pounds?|lb)\b",
    re.I,
)

NAME_PATTERN = re.compile(
    r"(?:patient\s+name|name\s+is|patient)\s+"
    r"([a-z][a-z\s\.]{1,40}?)"
    r"(?=,|\.|temperature|temp|blood|pulse|oxygen|spo2|age|gender|respiratory|height|weight|feet|pounds|$)",
    re.I,
)
