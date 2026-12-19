"""Core data types for Vouchard."""

from dataclasses import dataclass, field
from typing import Literal, Optional


@dataclass
class ParsedArtifact:
    type: Literal["model", "test"]
    external_id: str  # e.g. "model.fct_orders"
    name: str
    raw_code: str  # raw_code or compiled_code or ""
    columns: list[str]
    description: Optional[str] = None
    meta: Optional[dict] = None
    tags: Optional[list[str]] = None
    refs: list[str] = field(default_factory=list)
    sources: list[dict] = field(default_factory=list)


@dataclass
class ParseResult:
    artifacts: list[ParsedArtifact]
    node_count: int
    model_count: int
    test_count: int
    warnings: list[str]


@dataclass
class NumericToken:
    column: str
    operator: str  # <, <=, >, >=, =, !=, between
    value: float
    clause: Literal["where", "having"] = "where"


@dataclass
class SqlHashes:
    canonical_hash: str
    schema_hash: str
    logic_hash: str
    description_hash: str
    meta_hash: str
    dep_hash: str
    numeric_tokens: list[NumericToken]
    columns: list[str]
    definition_text: Optional[str]
    parse_failed: bool = False


@dataclass
class ClaimNumber:
    value: float
    unit: Optional[Literal["day", "week", "month", "hour", "minute", "percent", "dollar"]]
    raw: str
    span: tuple[int, int]


@dataclass
class FingerprintComparison:
    match: bool
    mismatches: list[dict]  # [{ claimValue, artifactValue, column }]


ChangeType = Literal[
    "cosmetic",
    "dependency",
    "schema",
    "logic",
    "numeric",
    "definition_changed",
    "demo",
]
Severity = Literal["low", "medium", "high", "critical"]


@dataclass
class DriftCandidate:
    artifact_external_id: str
    change_type: ChangeType
    severity: Severity
    detail: dict  # { oldValue?, newValue?, oldDescription?, newDescription? }


@dataclass
class DriftResult:
    changed: list[str]
    added: list[str]
    removed: list[str]
    candidates: list[DriftCandidate]
    summary: dict[str, int]


FreshnessStatus = Literal["fresh", "stale", "expired"]


@dataclass
class FreshnessResult:
    status: FreshnessStatus
    days_since: int
    expires_in: int


@dataclass
class DraftClaim:
    statement: str
    source_kind: Literal["schema_yml"]
    source_locator: str
    artifact_external_id: Optional[str] = None
    suggested_owner: Optional[str] = None
    suggested_domain: Optional[str] = None
    suggested_slo_days: Optional[int] = None
    commit_sha: Optional[str] = None


@dataclass
class DuplicateMatch:
    claim_id: str
    statement: str
    similarity: float
    match_type: Literal["exact", "near"]
