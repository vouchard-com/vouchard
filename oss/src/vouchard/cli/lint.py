"""vow lint — validate claim YAML files against spec and dbt manifest."""

from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path
from typing import Optional

import typer
import yaml
from rich.console import Console

from vouchard.freshness import compute_freshness
from vouchard.parser import ManifestParseError, parse_manifest
from vouchard.spec import validate_claim

console = Console(stderr=True)


def lint_cmd(
    dir: Path = typer.Argument(Path("claims"), help="Directory containing *.claim.yaml files"),
    manifest: Optional[Path] = typer.Option(None, "--manifest", help="Path to dbt manifest.json"),
    json_out: bool = typer.Option(False, "--json", help="Emit JSON output to stdout"),
) -> None:
    """Validate claim files and check dependencies against manifest.json."""
    if not dir.exists() or not dir.is_dir():
        console.print(f"[red]Claims directory not found:[/red] {dir}")
        raise typer.Exit(2)

    claim_files = sorted(dir.glob("*.claim.yaml")) + sorted(dir.glob("*.claim.yml"))
    if not claim_files:
        console.print(f"[red]no claims found in {dir}[/red]")
        raise typer.Exit(2)

    artifact_ids: set[str] | None = None
    short_ids: set[str] | None = None
    if manifest is not None:
        if not manifest.exists():
            console.print(f"[red]Manifest not found:[/red] {manifest}")
            raise typer.Exit(2)
        try:
            parsed = parse_manifest(json.loads(manifest.read_text(encoding="utf-8")))
            artifact_ids = {a.external_id for a in parsed.artifacts}
            short_ids = {f"{a.type}.{a.name}" for a in parsed.artifacts}
        except (json.JSONDecodeError, ManifestParseError) as exc:
            console.print(f"[red]Invalid manifest:[/red] {exc}")
            raise typer.Exit(2)

    results = []
    errors_count = 0
    warnings_count = 0

    for f in claim_files:
        raw_text = f.read_text(encoding="utf-8")
        ok, res = validate_claim(raw_text)
        if not ok:
            errors_count += 1
            results.append({"file": str(f), "status": "error", "errors": res})
            continue

        assert isinstance(res, dict)
        cid = res.get("claim_id") or f.stem
        claim_errors = []
        claim_warnings = []

        if artifact_ids is not None:
            for dep in res.get("depends_on") or []:
                ext_id = dep.get("external_id")
                if ext_id not in artifact_ids and (short_ids is None or ext_id not in short_ids):
                    claim_errors.append(f"depends_on: {ext_id} not found")

        lva_raw = res.get("last_verified_at")
        if lva_raw:
            try:
                lva = datetime.fromisoformat(str(lva_raw).replace("Z", "+00:00"))
                fr = compute_freshness(lva, lva, int(res.get("freshness_slo_days", 30)))
                if fr.status in ("stale", "expired"):
                    claim_warnings.append(f"SLO {fr.status} ({-fr.expires_in} days over)")
            except Exception:
                pass

        if claim_errors:
            errors_count += 1
            status = "error"
        elif claim_warnings:
            warnings_count += 1
            status = "warn"
        else:
            status = "ok"

        results.append(
            {
                "file": str(f),
                "claim_id": cid,
                "domain": res.get("domain"),
                "owner": res.get("owner"),
                "status": status,
                "errors": claim_errors,
                "warnings": claim_warnings,
            }
        )

    if json_out:
        typer.echo(
            json.dumps(
                {
                    "ok": errors_count == 0,
                    "errors": errors_count,
                    "warnings": warnings_count,
                    "results": results,
                },
                indent=2,
            )
        )
    else:
        for r in results:
            cid = r.get("claim_id", r["file"])
            if r["status"] == "ok":
                console.print(f"  {cid:<8} [green]✓ ok[/green]    {r.get('domain',''):<10} {r.get('owner','')}")
            elif r["status"] == "warn":
                console.print(
                    f"  {cid:<8} [yellow]⚠ warn[/yellow]  {r.get('domain',''):<10} {'; '.join(r['warnings'])}"
                )
            else:
                console.print(
                    f"  {cid:<8} [red]✗ err[/red]   {r.get('domain',''):<10} {r.get('errors')}"
                )
        console.print(f"\n  {len(results) - errors_count - warnings_count} valid · {errors_count} error · {warnings_count} warning")

    if errors_count > 0:
        raise typer.Exit(1)
