"""FastAPI core service wrapping vouchard OSS core for the hosted app."""

from __future__ import annotations

from datetime import datetime
from typing import Optional

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

from vouchard import (
    conflicts,
    drift,
    duplicates,
    fingerprint,
    freshness,
    parser,
    schema_yml,
    sql_hash,
)
from vouchard.types import ParsedArtifact

app = FastAPI(title="vouchard-core", version="0.1.0")


class ManifestBody(BaseModel):
    manifest: dict


class SchemaYmlBody(BaseModel):
    yaml: str
    filePath: str = "schema.yml"
    commitSha: Optional[str] = None


class HashSqlBody(BaseModel):
    sql: str
    dialect: str = "postgres"
    description: Optional[str] = None
    meta: Optional[dict] = None
    tags: Optional[list[str]] = None


class DriftBody(BaseModel):
    prev: list[dict]
    next: list[dict]
    dialect: str = "postgres"


class FingerprintBody(BaseModel):
    statement: str
    tokens: Optional[list[dict]] = None


class DuplicatesBody(BaseModel):
    candidate: str
    existing: list[dict]


class ConflictsBody(BaseModel):
    claim: dict
    artifacts: list[dict]
    existing: list[dict] = []


class FreshnessBody(BaseModel):
    lastVerifiedAt: Optional[str] = None
    createdAt: str
    sloDays: int


@app.get("/health")
def health():
    return {"ok": True}


@app.post("/parse-manifest")
def parse_manifest_endpoint(body: ManifestBody):
    try:
        r = parser.parse_manifest(body.manifest)
        return {
            "artifacts": [a.__dict__ for a in r.artifacts],
            "nodeCount": r.node_count,
            "modelCount": r.model_count,
            "testCount": r.test_count,
            "warnings": r.warnings,
        }
    except parser.ManifestParseError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/parse-schema-yml")
def parse_schema_yml_endpoint(body: SchemaYmlBody):
    drafts = schema_yml.parse_schema_yml(body.yaml, body.filePath, body.commitSha)
    return {"drafts": [d.__dict__ for d in drafts]}


@app.post("/hash-sql")
def hash_sql_endpoint(body: HashSqlBody):
    h = sql_hash.hash_sql(
        body.sql,
        dialect=body.dialect,
        description=body.description,
        meta=body.meta,
        tags=body.tags,
    )
    return {
        "canonicalHash": h.canonical_hash,
        "schemaHash": h.schema_hash,
        "logicHash": h.logic_hash,
        "descriptionHash": h.description_hash,
        "metaHash": h.meta_hash,
        "depHash": h.dep_hash,
        "numericTokens": [t.__dict__ for t in h.numeric_tokens],
        "columns": h.columns,
        "definitionText": h.definition_text,
        "parseFailed": h.parse_failed,
    }


def _to_artifact(d: dict) -> ParsedArtifact:
    return ParsedArtifact(
        type=d.get("type", "model"),
        external_id=d.get("external_id") or d.get("externalId", ""),
        name=d.get("name", ""),
        raw_code=d.get("raw_code") or d.get("rawCode") or "",
        columns=d.get("columns") or [],
        description=d.get("description") or d.get("definitionText"),
        meta=d.get("meta"),
        tags=d.get("tags"),
        refs=d.get("refs") or [],
        sources=d.get("sources") or [],
    )


@app.post("/compute-drift")
def compute_drift_endpoint(body: DriftBody):
    prev = [_to_artifact(p) for p in body.prev]
    next_ = [_to_artifact(n) for n in body.next]
    res = drift.compute_drift(prev, next_, dialect=body.dialect)
    return {
        "changed": res.changed,
        "added": res.added,
        "removed": res.removed,
        "candidates": [
            {
                "artifactExternalId": c.artifact_external_id,
                "changeType": c.change_type,
                "severity": c.severity,
                "detail": c.detail,
            }
            for c in res.candidates
        ],
        "summary": res.summary,
    }


@app.post("/fingerprint")
def fingerprint_endpoint(body: FingerprintBody):
    nums = fingerprint.extract_numbers(body.statement)
    res: dict = {"numbers": [n.__dict__ for n in nums]}
    if body.tokens is not None:
        cmp = fingerprint.compare_fingerprint(nums, body.tokens)
        res["comparison"] = {"match": cmp.match, "mismatches": cmp.mismatches}
    return res


@app.post("/detect-duplicates")
def detect_duplicates_endpoint(body: DuplicatesBody):
    matches = duplicates.find_duplicates(body.candidate, body.existing)
    return {
        "normalized": duplicates.normalize_statement(body.candidate),
        "matches": [m.__dict__ for m in matches[:5]],
    }


@app.post("/detect-conflicts")
def detect_conflicts_endpoint(body: ConflictsBody):
    found = conflicts.detect_conflicts_for_claim(body.claim, body.artifacts, body.existing)
    return {"conflicts": found}


@app.post("/compute-freshness")
def compute_freshness_endpoint(body: FreshnessBody):
    lva = (
        datetime.fromisoformat(body.lastVerifiedAt.replace("Z", "+00:00"))
        if body.lastVerifiedAt
        else None
    )
    ca = datetime.fromisoformat(body.createdAt.replace("Z", "+00:00"))
    res = freshness.compute_freshness(lva, ca, body.sloDays)
    return {"status": res.status, "daysSince": res.days_since, "expiresIn": res.expires_in}
