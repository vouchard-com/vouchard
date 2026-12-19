"""vow claims — list local claim files with freshness and approval status."""

from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path

import typer
import yaml
from rich.console import Console

from vouchard.freshness import compute_freshness

console = Console(stderr=True)


def claims_cmd(
    dir: Path = typer.Option(Path("claims"), "--dir", help="Claims directory"),
    stale: bool = typer.Option(False, "--stale", help="Show only stale or expired claims"),
    drafts: bool = typer.Option(False, "--drafts", help="Show only draft claims"),
    json_out: bool = typer.Option(False, "--json", help="Emit JSON to stdout"),
) -> None:
    """List local claims and their freshness status."""
    if not dir.exists():
        console.print(f"[red]Claims directory not found:[/red] {dir}")
        raise typer.Exit(2)

    items = []
    for f in sorted(dir.glob("*.claim.yaml")) + sorted(dir.glob("*.claim.yml")):
        try:
            data = yaml.safe_load(f.read_text(encoding="utf-8"))
        except Exception:
            continue
        if not isinstance(data, dict):
            continue

        approval = data.get("approval", "approved")
        slo = int(data.get("freshness_slo_days", 30))
        lva_raw = data.get("last_verified_at")
        status = "fresh"
        detail = ""
        if lva_raw:
            try:
                lva = datetime.fromisoformat(str(lva_raw).replace("Z", "+00:00"))
                fr = compute_freshness(lva, lva, slo)
                status = fr.status
                if fr.expires_in < 0:
                    detail = f"{-fr.expires_in} days over"
            except Exception:
                pass
        elif approval == "draft":
            status = "draft"

        if stale and status not in ("stale", "expired"):
            continue
        if drafts and approval != "draft":
            continue

        items.append(
            {
                "claim_id": data.get("claim_id") or f.stem,
                "statement": data.get("statement", ""),
                "domain": data.get("domain", ""),
                "owner": data.get("owner", ""),
                "approval": approval,
                "status": status,
                "detail": detail,
                "file": str(f),
            }
        )

    if json_out:
        typer.echo(json.dumps(items, indent=2))
        return

    for it in items:
        console.print(
            f"  {it['claim_id']:<8} {it['statement'][:45]:<47} {it['status']:<10} {it['detail']}"
        )
