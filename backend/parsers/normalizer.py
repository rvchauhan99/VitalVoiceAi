"""Transcript normalization and spoken-number conversion."""

import re
from typing import Optional

try:
    from word2number import w2n
except ImportError:  # pragma: no cover
    w2n = None  # type: ignore

# Sequences of English number words (longest match first via iterative scan)
_NUMBER_WORD = (
    r"(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|"
    r"thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|"
    r"thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|and|oh)"
)
_SPOKEN_NUM_RE = re.compile(
    rf"\b{_NUMBER_WORD}(?:[\s-]+{_NUMBER_WORD})*\b",
    re.IGNORECASE,
)

_HOMOPHONE_FIXES = (
    (re.compile(r"\btoo\b(?=\s*(?:hundred|\d))", re.I), "two"),
    (re.compile(r"\bfor\b(?=\s*(?:percent|hundred))", re.I), "four"),
    (re.compile(r"\bwon\b(?=\s+hundred)", re.I), "one"),
)


def normalize_transcript(text: str) -> str:
    """Lowercase, collapse whitespace, fix common STT quirks."""
    t = text.lower().replace("\n", " ")
    t = t.replace("°", "").replace("'", "'")
    # Normalize BP separators before lowercasing already done
    t = re.sub(r"(\d)\s*/\s*(\d)", r"\1 over \2", t)
    t = re.sub(r"(\d)\s+by\s+(\d)", r"\1 over \2", t, flags=re.I)
    for pat, repl in _HOMOPHONE_FIXES:
        t = pat.sub(repl, t)
    t = re.sub(r"\s+", " ", t).strip()
    return t


def _try_word_to_num(phrase: str) -> Optional[int]:
    if w2n is None:
        return None
    cleaned = re.sub(r"\band\b", " ", phrase, flags=re.I)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    if not cleaned:
        return None
    try:
        val = w2n.word_to_num(cleaned)
        if isinstance(val, float):
            return int(val) if val == int(val) else None
        return int(val)
    except (ValueError, AttributeError):
        return None


def convert_spoken_numbers(text: str) -> str:
    """Replace spoken number phrases with digits (e.g. ninety six -> 96)."""
    if w2n is None:
        return text

    def _replace(match: re.Match) -> str:
        phrase = match.group(0)
        val = _try_word_to_num(phrase)
        if val is not None:
            return str(val)
        return phrase

    return _SPOKEN_NUM_RE.sub(_replace, text)


def prepare_transcript(text: str) -> str:
    """Full pipeline: normalize then convert spoken numbers."""
    t = normalize_transcript(text)
    return convert_spoken_numbers(t)
