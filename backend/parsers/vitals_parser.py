"""Enhanced free vitals extraction from transcript text."""

import re
from typing import Any, Dict, List, Optional

from parsers.normalizer import prepare_transcript
from parsers import patterns as p
from parsers.scoring import pick_best


def _first_group_float(m: re.Match, idx: int = 1) -> Optional[float]:
    g = m.group(idx)
    if g is None:
        return None
    return float(g)


def _first_group_int(m: re.Match, idx: int = 1) -> Optional[int]:
    val = _first_group_float(m, idx)
    if val is None:
        return None
    return int(val)


def _extract_bp(text: str) -> Optional[str]:
    def transform(m: re.Match) -> str:
        return f"{m.group(1)}/{m.group(2)}"

    best = pick_best(text, p.BP_PATTERN, p.BP_KEYWORDS, transform)
    if best:
        return str(best.value)
    return None


def _extract_from_patterns(
    text: str,
    pattern_list: List[re.Pattern],
    keywords: List[re.Pattern],
    *,
    group: int = 1,
    as_float: bool = False,
    require_keyword: bool = False,
    valid_range: Optional[tuple] = None,
) -> Optional[float]:
    def transform(m: re.Match):
        val = _first_group_float(m, group)
        if val is None:
            return None
        if valid_range:
            lo, hi = valid_range
            if not (lo <= val <= hi):
                return None
        return val

    for pat in pattern_list:
        best = pick_best(
            text,
            pat,
            keywords,
            transform,
            require_keyword=require_keyword,
        )
        if best is not None:
            return float(best.value) if as_float else float(best.value)
    return None


def _extract_temperature(text: str) -> Optional[float]:
    def _valid_temp_match(m: re.Match) -> Optional[float]:
        # Do not treat pulse values as temperature (e.g. "96 bpm")
        tail = text[m.end() : m.end() + 8]
        if re.match(r"\s*bpm\b", tail, re.I):
            return None
        val = _first_group_float(m, 1)
        if val is not None and 90 <= val <= 110:
            return val
        return None

    for pat in (p.TEMP_PREFIX, p.TEMP_SUFFIX, p.TEMP_REVERSE):
        best = pick_best(text, pat, p.TEMP_KEYWORDS, _valid_temp_match)
        if best is not None:
            return float(best.value)
    m = re.search(r"(\d{2,3})\s*fever\b", text, re.I)
    if m:
        v = float(m.group(1))
        if 90 <= v <= 110:
            return v
    return None


def _extract_pulse(text: str) -> Optional[int]:
    val = _extract_from_patterns(
        text,
        [p.PULSE_PREFIX, p.PULSE_SUFFIX, p.PULSE_REVERSE],
        p.PULSE_KEYWORDS,
        valid_range=(30, 220),
    )
    return int(val) if val is not None else None


def _extract_spo2(text: str) -> Optional[int]:
    val = _extract_from_patterns(
        text,
        [p.SPO2_PREFIX, p.SPO2_SUFFIX, p.SPO2_REVERSE],
        p.SPO2_KEYWORDS,
        valid_range=(50, 100),
    )
    if val is not None:
        return int(val)
    # Standalone "94 percent" near oxygen context already handled; try percent after sat
    m = re.search(
        r"(?:spo2|o2\s*sat|oxygen|saturation)\s*(?:is|of|at)?\s*(\d{2,3})\s*(?:percent|%)",
        text,
        re.I,
    )
    if m:
        v = int(m.group(1))
        if 50 <= v <= 100:
            return v
    return None


def _extract_respiratory_rate(text: str) -> Optional[int]:
    val = _extract_from_patterns(
        text,
        [p.RR_PREFIX, p.RR_SUFFIX, p.RR_REVERSE],
        p.RR_KEYWORDS,
        valid_range=(4, 60),
    )
    return int(val) if val is not None else None


def _extract_age(text: str) -> Optional[int]:
    m = p.AGE_PATTERN.search(text)
    if not m:
        return None
    age_str = m.group(1) or m.group(2)
    try:
        age = int(age_str)
        if 0 < age < 130:
            return age
    except (TypeError, ValueError):
        pass
    return None


def _extract_gender(text: str) -> Optional[str]:
    if p.GENDER_FEMALE.search(text):
        return "female"
    if p.GENDER_MALE.search(text) and not p.GENDER_FEMALE.search(text):
        return "male"
    return None


def _extract_height(text: str) -> tuple:
    for pat in (p.HEIGHT_PATTERN, p.HEIGHT_PATTERN_ALT):
        m = pat.search(text)
        if m:
            try:
                feet = int(m.group(1))
                inches = min(max(int(m.group(2)), 0), 11)
                if 3 <= feet <= 8:
                    return feet, inches
            except ValueError:
                continue
    return None, None


def _extract_weight(text: str) -> Optional[float]:
    m = p.WEIGHT_PATTERN.search(text)
    if not m:
        return None
    g = m.group(1) or m.group(2) if m.lastindex and m.lastindex >= 2 else m.group(1)
    if g is None:
        # weight pattern has two alternatives
        for i in range(1, (m.lastindex or 0) + 1):
            if m.group(i):
                g = m.group(i)
                break
    if not g:
        return None
    try:
        w = float(g)
        if 50 <= w <= 500:
            return w
    except ValueError:
        pass
    return None


def _extract_name(text: str) -> Optional[str]:
    m = p.NAME_PATTERN.search(text)
    if not m:
        return None
    name = m.group(1).strip().title()
    if 2 <= len(name) <= 40 and name.lower() not in {"is", "the"}:
        return name
    return None


def extract_vitals_from_transcript(transcript: str) -> Dict[str, Any]:
    """
    Parse vitals from raw transcript text.
    Returns a dict matching ExtractedVitals fields.
    """
    text = prepare_transcript(transcript)
    height_feet, height_inches = _extract_height(text)

    result: Dict[str, Any] = {
        "patientName": _extract_name(text),
        "age": _extract_age(text),
        "gender": _extract_gender(text),
        "heightFeet": height_feet,
        "heightInches": height_inches,
        "weightLbs": _extract_weight(text),
        "temperature": _extract_temperature(text),
        "bloodPressure": _extract_bp(text),
        "pulse": _extract_pulse(text),
        "respiratoryRate": _extract_respiratory_rate(text),
        "spo2": _extract_spo2(text),
        "notes": None,
    }
    return result
