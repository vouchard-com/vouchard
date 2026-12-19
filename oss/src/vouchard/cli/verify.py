"""vow verify — verify a claim locally (YAML rewrite) or in hosted mode."""

from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

import httpx
import typer
import yaml
from rich.console import Console

from vouchard.conflicts import detect_conflicts_for_claim
from vouchard.parser import parse_manifest
from vouchard.sql_hash import hash_sql

console = Console(stderr=True)


def verify_cmd(
    claim_id: str = typer.Argument(..., help="Claim ID (e.g. C-1042)"),
    dir: Path = typer.Option(Path("claims"), "--dir", help="Local claims directory"),
    manifest: Optional[Path] = typer.Option(None, "--manifest", help="Optional manifest.json for conflict check"),
    token: Optional[str] = typer.Option(None, "--token", help="Hosted API token (or VOUCHARD_TOKEN)"),
    url: str = typer.Option(
        os.environ.get("VOUCHARD_URL", "https://vouchard.com"), "--url", help="Hosted URL"
    ),
    note: Optional[str] = typer.Option(None, "--note", help="Verification note"),
    force: bool = typer.Option(False, "--force", help="Verify even if open conflict exists"),
    accept_artifact: bool = typer.Option(
        False, "--accept-artifact", help="Update claim statement to match artifact numeric value"
    ),
    yes: bool = typer.Option(False, "--yes", "-y", help="Skip confirmation prompt on --accept-artifact"),
    dry_run: bool = typer.Option(False, "--dry-run", help="Preview without writing"),
    json_out: bool = typer.Option(False, "--json", help="Emit JSON to stdout"),
) -> None:
    """Verify a claim (hosted API if token present, otherwise local YAML rewrite)."""
    api_token = token or os.environ.get("VOUCHARD_TOKEN")

    if api_token:
        _verify_hosted(claim_id, api_token, url, note, force, accept_artifact, json_out)
        return

    _verify_local(claim_id, dir, manifest, force, accept_artifact, yes, dry_run, json_out)


def _verify_hosted(
    claim_id: str,
    api_token: str,
    url: str,
    note: str | None,
    force: bool,
    accept_artifact: bool,
    json_out: bool,
) -> None:
    body: dict = {}
    if note:
        body["note"] = note
    if accept_artifact:
        body["resolution"] = "accepted_artifact"
    elif force:
        body["resolution"] = "accepted_claim"

    r = httpx.post(
        f"{url.rstrip('/')}/api/claims/{claim_id}/verify",
        headers={"Authorization": f"Bearer {api_token}"},
        json=body,
        timeout=15.0,
    )
    if r.status_code == 409:
        data = r.json()
        console.print(f"[red]CONFLICT[/red] on {claim_id}: {data.get('conflict', {}).get('evidence')}")
        console.print("Resolve first: --accept-artifact or --force")
        raise typer.Exit(1)
    if r.status_code >= 400:
        console.print(f"[red]Error {r.status_code}:[/red] {r.text}")
        raise typer.Exit(1)

    if json_out:
        typer.echo(json.dumps(r.json(), indent=2))
    else:
        console.print(f"  {claim_id}  [green]verified[/green]")


def _verify_local(
    claim_id: str,
    dir: Path,
    manifest: Path | None,
    force: bool,
    accept_artifact: bool,
    yes: bool,
    dry_run: bool,
    json_out: bool,
) -> None:
    if not dir.exists():
        console.print(f"[red]Claims directory not found:[/red] {dir}")
        raise typer.Exit(2)

    target_file: Path | None = None
    claim_data: dict | None = None
    for f in sorted(dir.glob("*.claim.yaml")) + sorted(dir.glob("*.claim.yml")):
        data = yaml.safe_load(f.read_text(encoding="utf-8"))
        if isinstance(data, dict) and (data.get("claim_id") == claim_id or f.stem == claim_id):
            target_file = f
            claim_data = data
            break

    if not target_file or not claim_data:
        console.print(f"[red]Claim not found:[/red] {claim_id}")
        raise typer.Exit(1)

    # Optional conflict check against manifest.json
    if manifest and manifest.exists():
        parsed = parse_manifest(json.loads(manifest.read_text(encoding="utf-8")))
        dep_ids = {d.get("external_id") for d in (claim_data.get("depends_on") or []) if isinstance(d, dict)}
        linked = []
        for a in parsed.artifacts:
            short_id = f"{a.type}.{a.name}"
            if a.external_id in dep_ids or short_id in dep_ids:
                h = hash_sql(a.raw_code, description=a.description, meta=a.meta, tags=a.tags)
                linked.append(
                    {
                        "id": a.external_id,
                        "name": a.name,
                        "numeric_tokens": [t.__dict__ for t in h.numeric_tokens],
                    }
                )
        conflicts = detect_conflicts_for_claim(
            {"id": claim_id, "statement": claim_data.get("statement", "")}, linked, []
        )
        if conflicts:
            c0 = conflicts[0]
            ev = c0["evidence"]
            if accept_artifact and ev.get("artifactValue") is not None and ev.get("claimValue") is not None:
                old_num = str(int(ev["claimValue"]) if float(ev["claimValue"]).is_integer() else ev["claimValue"])
                new_num = str(
                    int(ev["artifactValue"]) if float(ev["artifactValue"]).is_integer() else ev["artifactValue"]
                )
                new_stmt = str(claim_data["statement"]).replace(old_num, new_num, 1)
                if not yes and not json_out and not dry_run:
                    console.print(f"  before: {claim_data['statement']}")
                    console.print(f"  after:  {new_stmt}")
                    if not typer.confirm("Apply statement update?", default=False):
                        raise typer.Exit(1)
                claim_data["statement"] = new_stmt
            elif not force:
                console.print(
                    f"  {claim_id}  {claim_data.get('statement')}\n"
                    f"  [red]CONFLICT:[/red] claim says {ev.get('claimValue')}, artifact says {ev.get('artifactValue')}\n"
                    f"  Resolve first:  vow verify {claim_id} --accept-artifact\n"
                    f"                  vow verify {claim_id} --force"
                )
                raise typer.Exit(1)

    now_iso = datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    claim_data["last_verified_at"] = now_iso
    if claim_data.get("approval") == "draft":
        claim_data["approval"] = "approved"

    if not dry_run:
        target_file.write_text(yaml.safe_dump(claim_data, sort_keys=False), encoding="utf-8")

    if json_out:
        typer.echo(json.dumps({"ok": True, "claim_id": claim_id, "last_verified_at": now_iso, "file": str(target_file)}))
    else:
        console.print(f"  {claim_id}  {claim_data.get('statement')}")
        console.print(f"  updated: {target_file} → last_verified_at = {now_iso}")
        console.print(f'  next:    git add {dir}/ && git commit -m "verify {claim_id}"')
