from pathlib import Path
import pytest
from vouchard.spec import validate_claim

EXAMPLES_DIR = Path(__file__).resolve().parent.parent / "examples" / "claims"


def test_all_example_claims_validate():
    files = sorted(EXAMPLES_DIR.glob("*.claim.yaml"))
    assert len(files) >= 3
    for f in files:
        ok, res = validate_claim(f.read_text(encoding="utf-8"))
        assert ok, f"{f.name} failed validation: {res}"
        assert isinstance(res, dict)


def test_empty_statement_rejected():
    ok, errs = validate_claim({"statement": "", "domain": "customer", "owner": "a@co.com"})
    assert not ok
    assert any(e["path"] == "statement" for e in errs)


def test_long_dbt_description_over_500_chars_validates():
    long_stmt = "Cohort definition: " + ("active policy in good standing; " * 30)
    assert len(long_stmt) > 500
    ok, res = validate_claim({"statement": long_stmt, "domain": "master", "owner": "a@co.com"})
    assert ok, res


def test_unknown_top_level_key_rejected():
    ok, errs = validate_claim(
        {"statement": "Active customer = 90 days", "domain": "customer", "owner": "a@co.com", "extra": 1}
    )
    assert not ok
