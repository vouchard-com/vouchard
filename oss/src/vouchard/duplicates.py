"""Duplicate claim detection via normalization and trigram Jaccard similarity."""

from __future__ import annotations

import re

from .types import DuplicateMatch


def normalize_statement(s: str) -> str:
    """Normalize punctuation, casing, and time units (e.g. 3 months -> 90days)."""
    s = s.lower()
    s = re.sub(r"[^\w\s]", " ", s)
    s = re.sub(r"\b(\d+(?:\.\d+)?)\s*(days?|weeks?|months?)\b", _days, s)
    return re.sub(r"\s+", " ", s).strip()


def _days(m: re.Match) -> str:
    n, u = float(m.group(1)), m.group(2)
    if u.startswith("week"):
        n *= 7
    elif u.startswith("month"):
        n *= 30
    return f"{int(n)}days"


def _trigrams(s: str) -> set[str]:
    p = f"  {s}  "
    return {p[i : i + 3] for i in range(len(p) - 2)}


def similarity(a: str, b: str) -> float:
    """Symmetric trigram Jaccard similarity in [0, 1]."""
    ta, tb = _trigrams(a), _trigrams(b)
    inter = len(ta & tb)
    union = len(ta | tb)
    return inter / union if union else 0.0


def find_duplicates(candidate: str, existing: list[dict]) -> list[DuplicateMatch]:
    """Find exact and near-duplicate claims among existing claims."""
    norm_c = normalize_statement(candidate)
    out: list[DuplicateMatch] = []
    for ex in existing:
        norm_e = normalize_statement(ex["statement"])
        if norm_e == norm_c:
            out.append(DuplicateMatch(ex["id"], ex["statement"], 1.0, "exact"))
            continue
        sim = similarity(norm_c, norm_e)
        if sim >= 0.75:
            out.append(DuplicateMatch(ex["id"], ex["statement"], sim, "near"))
    return sorted(out, key=lambda m: -m.similarity)
