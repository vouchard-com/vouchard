"""Rules-only conflict detection between claims and artifacts."""

from __future__ import annotations

import hashlib
import json

from .duplicates import find_duplicates
from .fingerprint import compare_fingerprint, extract_numbers


def detect_conflicts_for_claim(
    claim: dict,
    artifacts: list[dict],
    existing: list[dict] | None = None,
) -> list[dict]:
    """Detect numeric_mismatch, cross_source, and duplicate conflicts for a claim."""
    out: list[dict] = []
    statement = claim.get("statement", "")
    claim_id = claim.get("id", "")
    claim_nums = extract_numbers(statement)

    if claim_nums:
        for art in artifacts:
            tokens = art.get("numeric_tokens") or art.get("numericTokens") or []
            fp = compare_fingerprint(claim_nums, tokens)
            if not fp.match:
                for m in fp.mismatches:
                    ev = {
                        "claimValue": m["claimValue"],
                        "artifactValue": m["artifactValue"],
                        "column": m["column"],
                    }
                    out.append(
                        {
                            "conflictType": "numeric_mismatch",
                            "artifactId": art.get("id"),
                            "severity": "high",
                            "evidence": ev,
                            "dedupeKey": _key(claim_id, art.get("id"), "numeric_mismatch", ev),
                        }
                    )

    # Cross-source conflict: two linked artifacts disagree on the same numeric column
    if len(artifacts) >= 2:
        col_values: dict[str, list[tuple[dict, float]]] = {}
        for art in artifacts:
            tokens = art.get("numeric_tokens") or art.get("numericTokens") or []
            for t in tokens:
                col = t["column"] if isinstance(t, dict) else t.column
                val = float(t["value"] if isinstance(t, dict) else t.value)
                if col and col != "?":
                    col_values.setdefault(col, []).append((art, val))
        for col, pairs in col_values.items():
            distinct_vals = {v for _, v in pairs}
            if len(distinct_vals) > 1:
                art_a, val_a = pairs[0]
                art_b, val_b = next((a, v) for a, v in pairs[1:] if v != val_a)
                ev = {
                    "artifactA": art_a.get("name") or art_a.get("externalId"),
                    "artifactB": art_b.get("name") or art_b.get("externalId"),
                    "valueA": val_a,
                    "valueB": val_b,
                    "column": col,
                }
                out.append(
                    {
                        "conflictType": "cross_source",
                        "artifactId": art_a.get("id"),
                        "severity": "high",
                        "evidence": ev,
                        "dedupeKey": _key(claim_id, None, "cross_source", ev),
                    }
                )

    # Duplicate conflict
    if existing:
        other_claims = [e for e in existing if e.get("id") != claim_id]
        dups = find_duplicates(statement, other_claims)
        for d in dups:
            if d.match_type == "near":
                ev = {"similarity": round(d.similarity, 3), "otherClaimId": d.claim_id}
                out.append(
                    {
                        "conflictType": "duplicate",
                        "artifactId": None,
                        "severity": "medium",
                        "evidence": ev,
                        "dedupeKey": _key(claim_id, None, "duplicate", ev),
                    }
                )

    return out


def _key(claim_id: str, artifact_id: str | None, ctype: str, evidence: dict) -> str:
    raw = f"{claim_id}|{artifact_id or ''}|{ctype}|{json.dumps(evidence, sort_keys=True)}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()
