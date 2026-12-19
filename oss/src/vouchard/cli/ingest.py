"""vow ingest — parse dbt schema.yml files or folders into draft claim YAML files."""

from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path
from typing import Optional

import typer
import yaml
from rich.console import Console

from vouchard.schema_yml import parse_schema_yml

console = Console()


def _slugify(text: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return slug[:44] or "claim"


def _load_rc_paths() -> list[str]:
    rc = Path(".vowrc.json")
    if not rc.exists():
        return []
    try:
        data = json.loads(rc.read_text(encoding="utf-8"))
        if isinstance(data.get("schemaYmlPaths"), list):
            return [str(p) for p in data["schemaYmlPaths"] if p]
        if data.get("schemaYmlDir"):
            return [str(data["schemaYmlDir"])]
    except Exception:
        pass
    return []


def _resolve_yaml_files(inputs: list[str]) -> list[Path]:
    files: list[Path] = []
    seen: set[Path] = set()
    for raw in inputs:
        p = Path(raw)
        candidates: list[Path] = []
        if p.is_file():
            candidates = [p]
        elif p.is_dir():
            candidates = sorted(p.rglob("*.yml")) + sorted(p.rglob("*.yaml"))
        else:
            candidates = sorted(Path(".").glob(raw))
        for c in candidates:
            if c.is_file() and c.suffix.lower() in (".yml", ".yaml"):
                rc = c.resolve()
                if rc not in seen:
                    seen.add(rc)
                    files.append(c)
    return files


def _detect_dbt_project_name(start: Path) -> str | None:
    cur = start.resolve()
    if cur.is_file():
        cur = cur.parent
    for parent in [cur, *cur.parents]:
        proj = parent / "dbt_project.yml"
        if proj.is_file():
            try:
                data = yaml.safe_load(proj.read_text(encoding="utf-8"))
                if isinstance(data, dict) and data.get("name"):
                    return str(data["name"]).strip()
            except Exception:
                pass
    return None


def ingest_cmd(
    from_paths: Optional[list[Path]] = typer.Option(
        None,
        "--from",
        help="File(s) or dbt folder(s) containing schema.yml docs (defaults to .vowrc.json schemaYmlPaths)",
    ),
    out: Path = typer.Option(Path("claims"), "--out", help="Output directory for claim files"),
    project: Optional[str] = typer.Option(
        None, "--project", help="Optional dbt project name for 3-part model.<project>.<name> IDs"
    ),
    owner: Optional[str] = typer.Option(None, "--owner", help="Default owner email"),
    domain: str = typer.Option("customer", "--domain", help="Default domain"),
    slo: int = typer.Option(30, "--slo", help="Default freshness SLO days"),
    force: bool = typer.Option(False, "--force", help="Overwrite existing claim files"),
) -> None:
    """Ingest descriptions from dbt schema.yml file(s) or folders into draft claim files."""
    raw_inputs = [str(p) for p in from_paths] if from_paths else _load_rc_paths()
    if not raw_inputs:
        console.print("[red]No --from path provided and no schemaYmlPaths in .vowrc.json.[/red]")
        raise typer.Exit(2)

    yaml_files = _resolve_yaml_files(raw_inputs)
    if not yaml_files:
        console.print(f"[red]No .yml/.yaml files found in:[/red] {', '.join(raw_inputs)}")
        raise typer.Exit(2)

    out.mkdir(parents=True, exist_ok=True)
    written = 0
    skipped = 0
    idx = 0

    for yf in yaml_files:
        proj_name = project or _detect_dbt_project_name(yf)
        yaml_text = yf.read_text(encoding="utf-8")
        drafts = parse_schema_yml(yaml_text, file_path=str(yf))
        for d in drafts:
            idx += 1
            locator_part = d.source_locator.split("#")[-1].replace(".", "-")
            short_hash = hashlib.sha1(d.source_locator.encode("utf-8")).hexdigest()[:6]
            fname = f"{_slugify(locator_part)}-{short_hash}.claim.yaml"
            target = out / fname
            if target.exists() and not force:
                skipped += 1
                continue

            ext_id = d.artifact_external_id
            if ext_id and proj_name and ext_id.startswith("model.") and ext_id.count(".") == 1:
                ext_id = f"model.{proj_name}.{ext_id.split('.', 1)[1]}"

            claim_id = f"C-{1000 + idx}"
            payload = {
                "claim_id": claim_id,
                "statement": d.statement,
                "domain": d.suggested_domain or domain,
                "owner": d.suggested_owner or owner or "owner@company.com",
                "approval": "draft",
                "source": {"type": "schema_yml", "url": d.source_locator},
                "source_locator": d.source_locator,
                "depends_on": (
                    [{"type": "dbt_model", "external_id": ext_id}]
                    if ext_id
                    else []
                ),
                "freshness_slo_days": d.suggested_slo_days or slo,
            }
            target.write_text(yaml.safe_dump(payload, sort_keys=False), encoding="utf-8")
            console.print(f"  [green]wrote[/green]    {target} (source: {yf})")
            written += 1

    console.print(
        f"\n  scanned {len(yaml_files)} yaml file(s) · {written} draft claims written · {skipped} skipped · approval=draft"
    )
