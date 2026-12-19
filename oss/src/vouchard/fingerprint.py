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


_DATE_COL_HINTS = ("day", "date", "datediff", "dateadd", "interval", "window", "tenure", "age")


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
        if c.unit in ("day", "week", "month"):
            target_val = c.value * (7.0 if c.unit == "week" else (30.0 if c.unit == "month" else 1.0))
            date_tokens = [t for t in norm_tokens if any(h in t.column for h in _DATE_COL_HINTS)]
            exact = [t for t in norm_tokens if abs(t.value - target_val) < 1e-6]
            if exact:
                continue
            if date_tokens:
                mismatches.append(
                    {
                        "claimValue": target_val,
                        "artifactValue": date_tokens[0].value,
                        "column": date_tokens[0].column,
                    }
                )
            else:
                mismatches.append(
                    {"claimValue": target_val, "artifactValue": None, "column": None}
                )
        elif c.unit in ("dollar", "percent") or (c.unit is None and c.value > 1):
            exact = [t for t in norm_tokens if abs(t.value - c.value) < 1e-6]
            if exact or not norm_tokens:
                continue
            non_date = [
                t for t in norm_tokens
                if not any(h in t.column for h in _DATE_COL_HINTS) and t.value not in (0.0, 1.0)
            ]
            if non_date:
                mismatches.append(
                    {
                        "claimValue": c.value,
                        "artifactValue": non_date[0].value,
                        "column": non_date[0].column,
                    }
                )
    return FingerprintComparison(match=len(mismatches) == 0, mismatches=mismatches)
