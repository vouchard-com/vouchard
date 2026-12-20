"""Parse dbt manifest.json into ParsedArtifact objects."""

from __future__ import annotations

import re

from .types import ParseResult, ParsedArtifact


class ManifestParseError(ValueError):
    """Raised when the input JSON is not a valid dbt manifest."""


_REF_RE = re.compile(r"\{\{\s*ref\(\s*['\"]([^'\"]+)['\"]\s*\)\s*\}\}")
_SRC_RE = re.compile(r"\{\{\s*source\(\s*['\"]([^'\"]+)['\"]\s*,\s*['\"]([^'\"]+)['\"]\s*\)\s*\}\}")


def parse_manifest(json_data: dict) -> ParseResult:
    """Parse dbt manifest.json dictionary into artifacts."""
    if not isinstance(json_data, dict) or "nodes" not in json_data:
        raise ManifestParseError("Missing .nodes — is this a dbt manifest.json?")
    nodes = json_data["nodes"]
    if not isinstance(nodes, dict):
        raise ManifestParseError("nodes is not an object")

    artifacts: list[ParsedArtifact] = []
    warnings: list[str] = []

    for uid, node in nodes.items():
        if not isinstance(node, dict):
            continue
        rt = node.get("resource_type")
        if rt not in ("model", "test"):
            continue

        raw = node.get("raw_code") or node.get("compiled_code") or ""
        sql_code = node.get("compiled_code") or node.get("raw_code") or ""
        refs = sorted(set(_REF_RE.findall(raw)))
        sources = [{"source": a, "table": b} for a, b in _SRC_RE.findall(raw)]

        artifacts.append(
            ParsedArtifact(
                type=rt,
                external_id=uid,
                name=node.get("name") or uid,
                raw_code=sql_code,
                columns=list((node.get("columns") or {}).keys()),
                description=node.get("description"),
                meta=node.get("meta"),
                tags=node.get("tags") if isinstance(node.get("tags"), list) else None,
                refs=refs,
                sources=sources,
            )
        )

    return ParseResult(
        artifacts=artifacts,
        node_count=len(artifacts),
        model_count=sum(1 for a in artifacts if a.type == "model"),
        test_count=sum(1 for a in artifacts if a.type == "test"),
        warnings=warnings,
    )
