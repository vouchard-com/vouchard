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


def test_vow_ingest_fragmented_folders_and_vowrc(tmp_path: Path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    (tmp_path / "models" / "staging").mkdir(parents=True)
    (tmp_path / "models" / "marts").mkdir(parents=True)
    (tmp_path / "docs").mkdir(parents=True)

    (tmp_path / "models" / "staging" / "stg.yml").write_text(
        "version: 2\nmodels:\n  - name: stg_orders\n    description: 'Cleaned raw orders table from Stripe.'\n",
        encoding="utf-8",
    )
    (tmp_path / "models" / "marts" / "fct.yaml").write_text(
        "version: 2\nmodels:\n  - name: fct_orders\n    columns:\n      - name: days_since_order\n        description: 'Days since last order; active if <= 90.'\n",
        encoding="utf-8",
    )
    (tmp_path / "docs" / "extra.yml").write_text(
        "version: 2\nmodels:\n  - name: fct_orders\n    description: 'Order facts filtered to active customers.'\n",
        encoding="utf-8",
    )

    res_init = runner.invoke(app, ["init", "--paths", "models,docs"])
    assert res_init.exit_code == 0

    res_ingest = runner.invoke(app, ["ingest"])
    assert res_ingest.exit_code == 0
    assert len(list((tmp_path / "claims").glob("*.claim.yaml"))) == 3


def test_vow_lint_and_drift_match_3part_dbt_project_ids(tmp_path: Path):
    claims_dir = tmp_path / "claims"
    schema_path = FIXTURES / "schema.base.yml"
    res = runner.invoke(app, ["ingest", "--from", str(schema_path), "--out", str(claims_dir)])
    assert res.exit_code == 0

    # Manifest uses 3-part unique_id: model.<project>.<model>
    base = json.loads((FIXTURES / "manifest.base.json").read_text(encoding="utf-8"))
    node = base["nodes"].pop("model.fct_orders")
    node["unique_id"] = "model.ethos_dbt_mart.fct_orders"
    base["nodes"]["model.ethos_dbt_mart.fct_orders"] = node
    manifest_3part = tmp_path / "manifest.3part.json"
    manifest_3part.write_text(json.dumps(base), encoding="utf-8")

    res_lint = runner.invoke(app, ["lint", str(claims_dir), "--manifest", str(manifest_3part), "--json"])
    assert res_lint.exit_code == 0
    assert json.loads(res_lint.stdout)["ok"] is True

    # Also test dbt_project.yml auto-detection on ingest
    proj_dir = tmp_path / "my_dbt_proj"
    (proj_dir / "models").mkdir(parents=True)
    (proj_dir / "dbt_project.yml").write_text("name: 'ethos_dbt_mart'\n", encoding="utf-8")
    (proj_dir / "models" / "orders.yml").write_text(
        "version: 2\nmodels:\n  - name: fct_orders\n    description: 'Order facts in ethos mart.'\n",
        encoding="utf-8",
    )
    res_proj = runner.invoke(
        app, ["ingest", "--from", str(proj_dir / "models"), "--out", str(tmp_path / "claims_proj")]
    )
    assert res_proj.exit_code == 0
    written = list((tmp_path / "claims_proj").glob("*.claim.yaml"))
    assert len(written) == 1
    assert "model.ethos_dbt_mart.fct_orders" in written[0].read_text(encoding="utf-8")


def test_vow_extract_without_adapter_exits_1(tmp_path: Path, monkeypatch):
    monkeypatch.delenv("VOUCHARD_LLM_PROVIDER", raising=False)
    monkeypatch.delenv("VOUCHARD_LLM_KEY", raising=False)
    doc = tmp_path / "prd.md"
    doc.write_text("Active customer = ordered in 90 days", encoding="utf-8")
    res = runner.invoke(app, ["extract", "--from", str(doc)])
    assert res.exit_code == 1


def test_vow_drift_detailed_report_shows_old_new(tmp_path: Path):
    claims_dir = tmp_path / "claims"
    runner.invoke(app, ["ingest", "--from", str(FIXTURES / "schema.base.yml"), "--out", str(claims_dir)])
    res = runner.invoke(app, ["drift", "--before", str(FIXTURES / "manifest.base.json"), "--after", str(FIXTURES / "manifest.numeric-change.json"), "--claims", str(claims_dir)])
    assert res.exit_code == 1
    out = res.stdout + (res.stderr or "")
    assert "Vouchard drift report" in out
    assert "Old:" in out
    assert "New:" in out
    assert "90" in out
    assert "60" in out
    assert "vow verify" in out

