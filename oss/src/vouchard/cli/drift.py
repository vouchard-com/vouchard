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

_CHANGE_LABELS = {
    "numeric": "numeric threshold changed",
    "definition_changed": "description changed",
    "schema": "columns changed",
    "logic": "WHERE / JOIN / aggregation changed",
    "dependency": "upstream ref() changed",
    "cosmetic": "metadata only (tags/meta)",
}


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


def _print_detailed_report(affected_claims: list[dict], candidates: list, summary: dict, non_cosmetic_count: int) -> None:
    cosmetic_n = summary.get("cosmetic", 0)
    console.print("\nVouchard drift report")
    if not affected_claims and candidates:
        console.print("No local claims matched. Run `vow ingest` first to create claims from schema.yml.\n")
    console.print(f"{non_cosmetic_count} claim(s) need review · {cosmetic_n} cosmetic ignored\n")

    items = affected_claims
    if not items and candidates:
        items = [
            {
                "claim_id": None,
                "statement": None,
                "severity": c.severity,
                "drift": {"artifact": c.artifact_external_id, "changeType": c.change_type, **c.detail},
            }
            for c in candidates
            if c.change_type != "cosmetic"
        ]

    for i, item in enumerate(items, 1):
        d = item["drift"]
        change_type = d["changeType"]
        label = _CHANGE_LABELS.get(change_type, d.get("diffSummary") or "changed")
        console.print("━" * 60)
        console.print(f"{i}. {item['severity'].upper()} — {label}")
        console.print("━" * 60)
        if item.get("claim_id"):
            console.print(f"Claim ID:  {item['claim_id']}")
        if item.get("statement"):
            console.print(f"Statement: {item['statement']}")
        console.print(f"Model:     {d['artifact']}")
        if d.get("column"):
            console.print(f"Column:    {d['column']}")
        if "oldValue" in d or "newValue" in d:
            console.print(f"Old:       {d.get('oldValue')}")
            console.print(f"New:       {d.get('newValue')}")
            console.print("Meaning:   SQL value changed; claim is STALE until owner re-verifies.")
        elif "oldDescription" in d or "newDescription" in d:
            console.print(f"Old:       {d.get('oldDescription')}")
            console.print(f"New:       {d.get('newDescription')}")
            console.print("Meaning:   Definition changed; claim is STALE until owner re-verifies.")
        else:
            console.print(f"Meaning:   {d.get('diffSummary', label)}. Exact Old/New not available for this change type yet.")
        if item.get("owner"):
            console.print(f"Owner:     {item['owner']}")
        if item.get("last_verified_at"):
            console.print(f"Last verified: {item['last_verified_at']}")
        if item.get("claim_id"):
            console.print(f"Action:    vow verify {item['claim_id']}")
        console.print("")

    if cosmetic_n:
        console.print(f"Cosmetic ignored: {cosmetic_n} (formatting / tags / meta only)")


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
                        "owner": c.get("owner"),
                        "last_verified_at": c.get("last_verified_at"),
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
        _print_detailed_report(affected_claims, res.candidates, res.summary, non_cosmetic_count)

    if non_cosmetic_count > 0:
        raise typer.Exit(1)
