"""Parse dbt schema.yml files into DraftClaim objects."""

from __future__ import annotations

import yaml

from .types import DraftClaim

MIN_DESC = 10


def parse_schema_yml(
    yaml_text: str,
    file_path: str = "schema.yml",
    commit_sha: str | None = None,
) -> list[DraftClaim]:
    """Parse a dbt schema.yml/schema.yaml string into draft claims."""
    try:
        doc = yaml.safe_load(yaml_text)
    except Exception:
        return []
    if not isinstance(doc, dict):
        return []

    out: list[DraftClaim] = []
    for m in doc.get("models") or []:
        if not isinstance(m, dict):
            continue
        model_name = m.get("name")
        if not model_name:
            continue

        meta = m.get("meta") or {}
        if not isinstance(meta, dict):
            meta = {}
        config_meta = (m.get("config") or {}).get("meta") or {}
        if not isinstance(config_meta, dict):
            config_meta = {}

        owner = meta.get("owner") or config_meta.get("owner")
        domain = meta.get("domain") or config_meta.get("domain")
        vouchard_meta = meta.get("vouchard") or {}
        slo = vouchard_meta.get("slo_days") if isinstance(vouchard_meta, dict) else None

        desc = m.get("description")
        if isinstance(desc, str) and len(desc.strip()) >= MIN_DESC:
            out.append(
                DraftClaim(
                    statement=_clean(desc),
                    source_kind="schema_yml",
                    source_locator=f"{file_path}#{model_name}",
                    artifact_external_id=f"model.{model_name}",
                    suggested_owner=owner,
                    suggested_domain=domain,
                    suggested_slo_days=slo,
                    commit_sha=commit_sha,
                )
            )

        for c in m.get("columns") or []:
            if not isinstance(c, dict):
                continue
            col_name = c.get("name")
            cdesc = c.get("description")
            if not col_name or not isinstance(cdesc, str) or len(cdesc.strip()) < MIN_DESC:
                continue
            cmeta = c.get("meta") or {}
            if not isinstance(cmeta, dict):
                cmeta = {}
            cvouchard = cmeta.get("vouchard") or {}
            cslo = cvouchard.get("slo_days") if isinstance(cvouchard, dict) else None
            out.append(
                DraftClaim(
                    statement=_clean(cdesc),
                    source_kind="schema_yml",
                    source_locator=f"{file_path}#{model_name}.{col_name}",
                    artifact_external_id=f"model.{model_name}",
                    suggested_owner=cmeta.get("owner") or owner,
                    suggested_domain=cmeta.get("domain") or domain,
                    suggested_slo_days=cslo or slo,
                    commit_sha=commit_sha,
                )
            )
    return out


def _clean(s: str) -> str:
    return " ".join(s.split()).strip()
