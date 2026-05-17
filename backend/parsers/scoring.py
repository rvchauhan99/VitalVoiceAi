"""Pick the best regex match using proximity to field keywords."""

import re
from dataclasses import dataclass
from typing import List, Optional, Pattern, Tuple, Union


@dataclass
class MatchCandidate:
    value: Union[str, int, float]
    start: int
    end: int
    score: float = 0.0


def score_proximity(
    text: str,
    match_start: int,
    match_end: int,
    keywords: List[Pattern],
    window: int = 40,
) -> float:
    """Higher score when a keyword appears near the match."""
    snippet_start = max(0, match_start - window)
    snippet_end = min(len(text), match_end + window)
    snippet = text[snippet_start:snippet_end]
    best = 0.0
    for kw in keywords:
        for m in kw.finditer(snippet):
            # Distance from keyword to match center
            kw_pos = snippet_start + m.start()
            match_center = (match_start + match_end) / 2
            dist = abs(kw_pos - match_center)
            proximity = max(0.0, 1.0 - dist / window)
            best = max(best, proximity)
    return best


def pick_best(
    text: str,
    pattern: Pattern,
    keywords: List[Pattern],
    transform,
    *,
    require_keyword: bool = False,
    min_score: float = 0.15,
) -> Optional[MatchCandidate]:
    """Run pattern, score each match, return best after transform."""
    candidates: List[MatchCandidate] = []
    for m in pattern.finditer(text):
        try:
            value = transform(m)
        except (ValueError, TypeError, IndexError):
            continue
        if value is None:
            continue
        sc = score_proximity(text, m.start(), m.end(), keywords)
        if require_keyword and sc < min_score:
            continue
        candidates.append(
            MatchCandidate(value=value, start=m.start(), end=m.end(), score=sc)
        )

    if not candidates:
        return None

    # Prefer higher score; tie-break by earlier position
    candidates.sort(key=lambda c: (-c.score, c.start))
    return candidates[0]
