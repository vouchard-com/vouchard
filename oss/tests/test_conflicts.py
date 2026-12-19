from vouchard.conflicts import detect_conflicts_for_claim


def test_numeric_mismatch_creates_conflict():
    claim = {"id": "C-1", "statement": "Active customer = placed order in last 90 days"}
    artifacts = [
        {
            "id": "art-1",
            "name": "fct_orders",
            "numericTokens": [{"column": "days_since_order", "operator": "<=", "value": 60.0}],
        }
    ]
    res = detect_conflicts_for_claim(claim, artifacts, [])
    assert len(res) == 1
    assert res[0]["conflictType"] == "numeric_mismatch"
    assert res[0]["evidence"]["claimValue"] == 90.0
    assert res[0]["evidence"]["artifactValue"] == 60.0


def test_dedupe_key_deterministic():
    claim = {"id": "C-1", "statement": "Active customer = placed order in last 90 days"}
    artifacts = [
        {
            "id": "art-1",
            "name": "fct_orders",
            "numericTokens": [{"column": "days_since_order", "operator": "<=", "value": 60.0}],
        }
    ]
    r1 = detect_conflicts_for_claim(claim, artifacts, [])
    r2 = detect_conflicts_for_claim(claim, artifacts, [])
    assert r1[0]["dedupeKey"] == r2[0]["dedupeKey"]
