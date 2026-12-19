"""Main entry point for the vow CLI."""

import typer

from . import claims, drift, extract, ingest, init, lint, mcp, verify

app = typer.Typer(help="vouchard — verify your claims against dbt code", no_args_is_help=True)
app.command("lint")(lint.lint_cmd)
app.command("drift")(drift.drift_cmd)
app.command("ingest")(ingest.ingest_cmd)
app.command("extract")(extract.extract_cmd)
app.command("claims")(claims.claims_cmd)
app.command("verify")(verify.verify_cmd)
app.command("init")(init.init_cmd)
app.command("mcp")(mcp.mcp_cmd)

if __name__ == "__main__":
    app()
