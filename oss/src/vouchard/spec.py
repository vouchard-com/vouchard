"""Claim YAML spec validator."""

from __future__ import annotations

import copy
import json
from pathlib import Path
from typing import Any

import jsonschema
import yaml

_SCHEMA_PATH = Path(__file__).parent / "claim.schema.json"
CLAIM_SCHEMA: dict[str, Any] = json.loads(_SCHEMA_PATH.read_text(encoding="utf-8"))
_VALIDATOR = jsonschema.Draft202012Validator(
    CLAIM_SCHEMA, format_checker=jsonschema.FormatChecker()
)


def _format_path(path: list[Any]) -> str:
    parts: list[str] = []
    for p in path:
        if isinstance(p, int):
            if parts:
                parts[-1] = f"{parts[-1]}[{p}]"
            else:
                parts.append(f"[{p}]")
        else:
            parts.append(str(p))
    return ".".join(parts)


def validate_claim(raw: str | dict[str, Any]) -> tuple[bool, dict[str, Any] | list[dict[str, str]]]:
    """Validate a claim YAML string or dict against claim.schema.json."""
    if isinstance(raw, str):
        try:
            data = yaml.safe_load(raw)
        except Exception as exc:
            return (False, [{"path": "", "message": f"Invalid YAML: {exc}"}])
    else:
        data = raw

    if not isinstance(data, dict):
        return (False, [{"path": "", "message": "Claim must be a YAML mapping/object"}])

    errors: list[dict[str, str]] = []
    for err in sorted(_VALIDATOR.iter_errors(data), key=lambda e: list(e.path)):
        path = _format_path(list(err.path))
        if not path and err.validator == "required" and isinstance(err.message, str):
            # Extract missing field name if top-level required fails
            for req in CLAIM_SCHEMA.get("required", []):
                if f"'{req}'" in err.message:
                    path = req
                    break
        errors.append({"path": path, "message": err.message})

    if errors:
        return (False, errors)

    normalized = copy.deepcopy(data)
    normalized.setdefault("approval", "approved")
    normalized.setdefault("freshness_slo_days", 30)
    return (True, normalized)
