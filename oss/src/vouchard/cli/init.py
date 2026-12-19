"""vow init — initialize claims directory and .vowrc.json."""

from __future__ import annotations

import json
from pathlib import Path

import typer
from rich.console import Console

console = Console(stderr=True)


def init_cmd(
    dir: Path = typer.Option(Path("claims"), "--dir", help="Claims directory to create"),
) -> None:
    """Initialize a Vouchard claims directory and .vowrc.json."""
    dir.mkdir(parents=True, exist_ok=True)
    rc = Path(".vowrc.json")
    if not rc.exists():
        rc.write_text(
            json.dumps(
                {
                    "claimsDir": str(dir),
                    "manifestPath": "target/manifest.json",
                    "schemaYmlDir": "models",
                    "failOnError": True,
                },
                indent=2,
            )
            + "\n",
            encoding="utf-8",
        )
        console.print(f"[green]created[/green] {rc}")
    console.print(f"[green]ready[/green] {dir}/")
