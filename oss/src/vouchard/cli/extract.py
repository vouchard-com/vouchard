"""vow extract — extract draft claims from a document using BYOLLM adapter."""

from __future__ import annotations

import re
from pathlib import Path

import typer
import yaml
from rich.console import Console

from vouchard.llm.adapter import config_from_env, create_adapter

console = Console(stderr=True)


def extract_cmd(
    from_path: Path = typer.Option(..., "--from", help="Path to markdown/text document"),
    out: Path = typer.Option(Path("claims"), "--out", help="Output directory"),
    max_claims: int = typer.Option(20, "--max", help="Maximum claims to extract"),
    owner: str = typer.Option("owner@company.com", "--owner", help="Default owner email"),
) -> None:
    """Extract draft claims from a PRD or markdown document using BYO-Key LLM."""
    cfg = config_from_env()
    adapter = create_adapter(cfg)
    if not adapter.enabled or not adapter.is_available():
        console.print(
            "[red]No LLM adapter configured.[/red] Set VOUCHARD_LLM_PROVIDER and VOUCHARD_LLM_KEY."
        )
        raise typer.Exit(1)

    if not from_path.exists():
        console.print(f"[red]File not found:[/red] {from_path}")
        raise typer.Exit(2)

    text = from_path.read_text(encoding="utf-8")
    extracted = adapter.extract_claims(text, max_claims=max_claims)
    out.mkdir(parents=True, exist_ok=True)

    written = 0
    for idx, item in enumerate(extracted, start=1):
        stmt = str(item.get("statement", "")).strip()
        if len(stmt) < 10:
            continue
        slug = re.sub(r"[^a-z0-9]+", "-", stmt.lower()).strip("-")[:40] or f"extracted-{idx}"
        target = out / f"{slug}.claim.yaml"
        payload = {
            "claim_id": f"E-{1000 + idx}",
            "statement": stmt[:4000],
            "domain": str(item.get("domain") or "general")[:64],
            "owner": owner,
            "approval": "draft",
            "source": {"type": "prd", "url": str(from_path)},
            "freshness_slo_days": 30,
        }
        target.write_text(yaml.safe_dump(payload, sort_keys=False), encoding="utf-8")
        written += 1

    console.print(f"  {written} draft claims written to {out}/ (approval=draft)")
