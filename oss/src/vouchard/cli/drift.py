"""vow drift — compare two dbt manifest snapshots and report affected claims."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Optional

import typer
import yaml
from rich.console import Console

from vouchard.drift import compute_drift
from vouchard.parser import ManifestParseError, parse_manifest

console = Console(stderr=True)


def _load_claims(claims_dir: Path) -> list[dict]:
    if not claims_dir.exists():
        return []
    out = []
    for f in sorted(claims_dir.glob("*.claim.yaml")) + sorted(claims_dir.glob("*.claim.yml")):
        try:
            data = yaml.safe_load(f.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                data["_file"] = str(f)
                out.append(data)
        except Exception:
            continue
    return out


def drift_cmd(
    before: Path = typer.Option(..., "--before", help="Baseline manifest.json"),
    after: Path = typer.Option(..., "--after", help="Updated manifest.json"),
    claims: Path = typer.Option(Path("claims"), "--claims", help="Claims directory"),
    dialect: str = typer.Option("postgres", "--dialect", help="SQL dialect"),
    json_out: bool = typer.Option(False, "--json", help="Emit JSON output to stdout"),
) -> None:
    """Detect semantic and definition drift between two dbt manifests."""
    if not before.exists() or not after.exists():
        console.print("[red]Both --before and --after manifest files must exist.[/red]")
        raise typer.Exit(2)

    try:
        prev_art = parse_manifest(json.loads(before.read_text(encoding="utf-8"))).artifacts
        next_art = parse_manifest(json.loads(after.read_text(encoding="utf-8"))).artifacts
    except (json.JSONDecodeError, ManifestParseError) as exc:
        console.print(f"[red]Invalid manifest:[/red] {exc}")
        raise typer.Exit(2)

    res = compute_drift(prev_art, next_art, dialect=dialect)
    claim_list = _load_claims(claims)

    cand_by_art: dict[str, object] = {}
    art_by_short = {f"{a.type}.{a.name}": a.external_id for a in next_art}
    for c_item in res.candidates:
        cand_by_art[c_item.artifact_external_id] = c_item
    for short_id, full_id in art_by_short.items():
        if full_id in cand_by_art and short_id not in cand_by_art:
            cand_by_art[short_id] = cand_by_art[full_id]
    affected_claims = []
    non_cosmetic_count = 0

    for c in claim_list:
        deps = [d.get("external_id") for d in (c.get("depends_on") or []) if isinstance(d, dict)]
        for dep_id in deps:
            cand = cand_by_art.get(dep_id)
            if cand:
                if cand.change_type != "cosmetic":
                    non_cosmetic_count += 1
                affected_claims.append(
                    {
                        "claim_id": c.get("claim_id") or Path(c["_file"]).stem,
                        "statement": c.get("statement"),
                        "status": "fresh" if cand.change_type == "cosmetic" else "stale",
                        "stale_reason": (
                            "definition_changed"
                            if cand.change_type == "definition_changed"
                            else f"{cand.change_type}_changed"
                        ),
                        "severity": cand.severity,
                        "drift": {
                            "artifact": cand.artifact_external_id,
                            "changeType": cand.change_type,
                            **cand.detail,
                        },
                    }
                )

    # If no local claims matched, still count non-cosmetic artifact drifts
    if not claim_list:
        non_cosmetic_count = sum(1 for c in res.candidates if c.change_type != "cosmetic")

    if json_out:
        typer.echo(
            json.dumps(
                {
                    "ok": non_cosmetic_count == 0,
                    "claims": affected_claims,
                    "candidates": [
                        {
                            "artifact": c.artifact_external_id,
                            "changeType": c.change_type,
                            "severity": c.severity,
                            "detail": c.detail,
                        }
                        for c in res.candidates
                    ],
                    "summary": res.summary,
                },
                indent=2,
            )
        )
    else:
        for item in affected_claims:
            d = item["drift"]
            console.print(
                f"  {item['claim_id']:<8} {d['changeType']:<20} {d['artifact']}  [{item['severity'].upper()}]"
            )
        if not affected_claims and res.candidates:
            for c in res.candidates:
                console.print(f"  {c.artifact_external_id:<24} {c.change_type:<20} [{c.severity.upper()}]")
        cosmetic_n = res.summary.get("cosmetic", 0)
        console.print(f"\n  {non_cosmetic_count} drifts need review · {cosmetic_n} cosmetic ignored")

    if non_cosmetic_count > 0:
        raise typer.Exit(1)
