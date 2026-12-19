import json
from pathlib import Path
from typer.testing import CliRunner
from vouchard.cli.main import app

runner = CliRunner()
FIXTURES = Path(__file__).resolve().parent / "fixtures"


def test_vow_ingest_and_lint(tmp_path: Path):
    claims_dir = tmp_path / "claims"
    schema_path = FIXTURES / "schema.base.yml"
    res = runner.invoke(app, ["ingest", "--from", str(schema_path), "--out", str(claims_dir)])
    assert res.exit_code == 0
    assert len(list(claims_dir.glob("*.claim.yaml"))) == 2

    # Idempotent re-run
    res2 = runner.invoke(app, ["ingest", "--from", str(schema_path), "--out", str(claims_dir)])
    assert res2.exit_code == 0
    assert "0 draft claims written" in res2.stdout

    # Lint against manifest.base.json
    manifest_path = FIXTURES / "manifest.base.json"
    res_lint = runner.invoke(app, ["lint", str(claims_dir), "--manifest", str(manifest_path), "--json"])
    assert res_lint.exit_code == 0
    data = json.loads(res_lint.stdout)
    assert data["ok"] is True


def test_vow_drift_exits_1_on_numeric_change(tmp_path: Path):
    claims_dir = tmp_path / "claims"
    runner.invoke(app, ["ingest", "--from", str(FIXTURES / "schema.base.yml"), "--out", str(claims_dir)])
    res = runner.invoke(
        app,
        [
            "drift",
            "--before",
            str(FIXTURES / "manifest.base.json"),
            "--after",
            str(FIXTURES / "manifest.numeric-change.json"),
            "--claims",
            str(claims_dir),
            "--json",
        ],
    )
    assert res.exit_code == 1
    out = json.loads(res.stdout)
    assert out["ok"] is False
    assert out["summary"]["numeric"] == 1


def test_vow_verify_local_and_conflict(tmp_path: Path):
    claims_dir = tmp_path / "claims"
    runner.invoke(app, ["ingest", "--from", str(FIXTURES / "schema.base.yml"), "--out", str(claims_dir)])

    # Local verify without conflict
    res = runner.invoke(app, ["verify", "C-1001", "--dir", str(claims_dir), "--json"])
    assert res.exit_code == 0

    # Local verify with conflict (90 vs 60)
    res_conflict = runner.invoke(
        app,
        [
            "verify",
            "C-1001",
            "--dir",
            str(claims_dir),
            "--manifest",
            str(FIXTURES / "manifest.numeric-change.json"),
        ],
    )
    assert res_conflict.exit_code == 1

    # Resolve with --accept-artifact
    res_accept = runner.invoke(
        app,
        [
            "verify",
            "C-1001",
            "--dir",
            str(claims_dir),
            "--manifest",
            str(FIXTURES / "manifest.numeric-change.json"),
            "--accept-artifact",
            "--json",
        ],
    )
    assert res_accept.exit_code == 0


def test_vow_extract_without_adapter_exits_1(tmp_path: Path, monkeypatch):
    monkeypatch.delenv("VOUCHARD_LLM_PROVIDER", raising=False)
    monkeypatch.delenv("VOUCHARD_LLM_KEY", raising=False)
    doc = tmp_path / "prd.md"
    doc.write_text("Active customer = ordered in 90 days", encoding="utf-8")
    res = runner.invoke(app, ["extract", "--from", str(doc)])
    assert res.exit_code == 1
