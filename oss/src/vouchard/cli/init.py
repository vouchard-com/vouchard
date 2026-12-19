"""vow init — initialize claims directory and .vowrc.json."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Optional

import typer
from rich.console import Console

console = Console(stderr=True)


def init_cmd(
    dir: Path = typer.Option(Path("claims"), "--dir", help="Claims directory to create"),
    paths: Optional[str] = typer.Option(
        None,
        "--paths",
        help="Comma-separated dbt folders/globs containing schema.yml docs (e.g. models,docs)",
    ),
) -> None:
    """Initialize a Vouchard claims directory and .vowrc.json."""
    dir.mkdir(parents=True, exist_ok=True)
    schema_paths = (
        [p.strip() for p in paths.split(",") if p.strip()] if paths else ["models"]
    )
    rc = Path(".vowrc.json")
    if not rc.exists() or paths is not None:
        rc.write_text(
            json.dumps(
                {
                    "claimsDir": str(dir),
                    "manifestPath": "target/manifest.json",
                    "schemaYmlPaths": schema_paths,
                    "failOnError": False,
                },
                indent=2,
            )
            + "\n",
            encoding="utf-8",
        )
        console.print(f"[green]configured[/green] {rc} (schemaYmlPaths={schema_paths})")
    console.print(f"[green]ready[/green] {dir}/")
