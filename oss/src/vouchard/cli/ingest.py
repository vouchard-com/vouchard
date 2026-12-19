"""vow ingest — parse dbt schema.yml into draft claim YAML files."""

from __future__ import annotations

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
    return slug[:48] or "claim"


def ingest_cmd(
    from_path: Path = typer.Option(..., "--from", help="Path to dbt schema.yml"),
    out: Path = typer.Option(Path("claims"), "--out", help="Output directory for claim files"),
    owner: Optional[str] = typer.Option(None, "--owner", help="Default owner email"),
    domain: str = typer.Option("customer", "--domain", help="Default domain"),
    slo: int = typer.Option(30, "--slo", help="Default freshness SLO days"),
    force: bool = typer.Option(False, "--force", help="Overwrite existing claim files"),
) -> None:
    """Ingest descriptions from a dbt schema.yml into draft claim files."""
    if not from_path.exists():
        console.print(f"[red]File not found:[/red] {from_path}")
        raise typer.Exit(2)

    yaml_text = from_path.read_text(encoding="utf-8")
    drafts = parse_schema_yml(yaml_text, file_path=str(from_path))
    out.mkdir(parents=True, exist_ok=True)

    written = 0
    skipped = 0
    for idx, d in enumerate(drafts, start=1):
        locator_part = d.source_locator.split("#")[-1].replace(".", "-")
        fname = f"{_slugify(locator_part)}.claim.yaml"
        target = out / fname
        if target.exists() and not force:
            skipped += 1
            continue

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
                [{"type": "dbt_model", "external_id": d.artifact_external_id}]
                if d.artifact_external_id
                else []
            ),
            "freshness_slo_days": d.suggested_slo_days or slo,
        }
        target.write_text(yaml.safe_dump(payload, sort_keys=False), encoding="utf-8")
        console.print(f"  [green]wrote[/green]    {target} (source: schema_yml)")
        written += 1

    console.print(
        f"\n  {written} draft claims written · {skipped} skipped · approval=draft · review before committing"
    )
