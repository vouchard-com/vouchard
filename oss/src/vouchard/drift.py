"""Drift detection and classification engine."""

from __future__ import annotations

from .sql_hash import hash_sql
from .types import (
    ChangeType,
    DriftCandidate,
    DriftResult,
    NumericToken,
    ParsedArtifact,
    Severity,
    SqlHashes,
)


def compute_drift(
    prev: list[ParsedArtifact],
    next_: list[ParsedArtifact],
    dialect: str = "postgres",
) -> DriftResult:
    """Compare two snapshots of ParsedArtifacts and classify semantic/definition drift."""
    prev_map = {a.external_id: a for a in prev}
    next_map = {a.external_id: a for a in next_}

    added = [i for i in next_map if i not in prev_map]
    removed = [i for i in prev_map if i not in next_map]
    changed: list[str] = []
    candidates: list[DriftCandidate] = []

    for uid, n in next_map.items():
        p = prev_map.get(uid)
        if not p:
            continue

        ph = hash_sql(p.raw_code, dialect, p.description, p.meta, p.tags)
        nh = hash_sql(n.raw_code, dialect, n.description, n.meta, n.tags)

        if (
            ph.canonical_hash == nh.canonical_hash
            and ph.meta_hash == nh.meta_hash
            and ph.description_hash == nh.description_hash
            and ph.dep_hash == nh.dep_hash
        ):
            continue

        changed.append(uid)
        ctype, sev = classify_change(ph, nh)

        detail: dict = {"diffSummary": _summary(ctype)}
        if ctype == "numeric":
            for a, b in zip(ph.numeric_tokens, nh.numeric_tokens):
                if a.value != b.value or a.column != b.column:
                    detail.update(oldValue=a.value, newValue=b.value, column=a.column)
                    break
        elif ctype == "definition_changed":
            detail.update(oldDescription=ph.definition_text, newDescription=nh.definition_text)

        candidates.append(DriftCandidate(uid, ctype, sev, detail))

    summary: dict[str, int] = {}
    for c in candidates:
        summary[c.change_type] = summary.get(c.change_type, 0) + 1

    return DriftResult(changed, added, removed, candidates, summary)


def classify_change(prev: SqlHashes, next_: SqlHashes) -> tuple[ChangeType, Severity]:
    """Classify change in priority order: numeric > definition_changed > schema > logic > dep > cosmetic."""
    if _numeric_diff(prev.numeric_tokens, next_.numeric_tokens):
        return ("numeric", "critical")
    if prev.description_hash != next_.description_hash:
        return ("definition_changed", "high")
    if prev.schema_hash != next_.schema_hash:
        return ("schema", "high")
    if prev.logic_hash != next_.logic_hash:
        return ("logic", "high")
    if prev.dep_hash != next_.dep_hash:
        return ("dependency", "medium")
    if prev.meta_hash != next_.meta_hash:
        return ("cosmetic", "low")
    return ("cosmetic", "low")


def _numeric_diff(a: list[NumericToken], b: list[NumericToken]) -> bool:
    if len(a) != len(b):
        return True
    return any(x.value != y.value or x.column != y.column for x, y in zip(a, b))


def _summary(t: str) -> str:
    return {
        "numeric": "numeric threshold changed",
        "definition_changed": "description changed",
        "schema": "columns changed",
        "logic": "WHERE / JOIN / aggregation changed",
        "dependency": "upstream ref() changed",
        "cosmetic": "metadata only (tags/meta)",
    }.get(t, "changed")
