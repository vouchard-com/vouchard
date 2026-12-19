"""Claim numeric fingerprint extraction and comparison."""

from __future__ import annotations

import re

from .types import ClaimNumber, FingerprintComparison, NumericToken

_NUM_RE = re.compile(
    r"(\$?)(\d+(?:\.\d+)?)\s*(days?|weeks?|months?|hours?|minutes?|%|percent|d|w|m|h)?\b",
    re.IGNORECASE,
)


def extract_numbers(statement: str) -> list[ClaimNumber]:
    """Extract numeric tokens and normalized units from a claim statement."""
    out: list[ClaimNumber] = []
    for m in _NUM_RE.finditer(statement):
        dollar, num, unit_raw = m.group(1), m.group(2), m.group(3)
        out.append(
            ClaimNumber(
                value=float(num),
                unit=_normalize_unit(dollar, unit_raw),
                raw=m.group(0).strip(),
                span=(m.start(), m.end()),
            )
        )
    return out


def _normalize_unit(dollar: str, u: str | None):
    if dollar == "$":
        return "dollar"
    if not u:
        return None
    u = u.lower()
    if u.startswith("day") or u == "d":
        return "day"
    if u.startswith("week") or u == "w":
        return "week"
    if u.startswith("month") or u == "m":
        return "month"
    if u.startswith("hour") or u == "h":
        return "hour"
    if u.startswith("minute"):
        return "minute"
    if u.startswith("%") or u.startswith("percent"):
        return "percent"
    return None


def compare_fingerprint(
    claim_nums: list[ClaimNumber],
    tokens: list[NumericToken | dict],
) -> FingerprintComparison:
    """Compare claim numeric fingerprints against SQL numeric tokens."""
    norm_tokens: list[NumericToken] = []
    for t in tokens:
        if isinstance(t, NumericToken):
            norm_tokens.append(t)
        elif isinstance(t, dict):
            norm_tokens.append(
                NumericToken(
                    column=str(t.get("column", "?")),
                    operator=str(t.get("operator", "=")),
                    value=float(t.get("value", 0)),
                    clause=t.get("clause", "where"),
                )
            )

    mismatches: list[dict] = []
    for c in claim_nums:
        target_val = c.value
        if c.unit == "week":
            target_val = c.value * 7
        elif c.unit == "month":
            target_val = c.value * 30
        elif c.unit not in ("day",):
            continue

        day_tokens = [t for t in norm_tokens if "day" in t.column]
        exact = [t for t in norm_tokens if abs(t.value - target_val) < 1e-6]

        if exact:
            continue
        if day_tokens:
            mismatches.append(
                {
                    "claimValue": target_val,
                    "artifactValue": day_tokens[0].value,
                    "column": day_tokens[0].column,
                }
            )
        else:
            mismatches.append(
                {
                    "claimValue": target_val,
                    "artifactValue": None,
                    "column": None,
                }
            )
    return FingerprintComparison(match=len(mismatches) == 0, mismatches=mismatches)
