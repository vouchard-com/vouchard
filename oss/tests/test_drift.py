import json
from pathlib import Path
from vouchard.parser import parse_manifest
from vouchard.drift import compute_drift

FIXTURES = Path(__file__).resolve().parent / "fixtures"


def _load(name: str):
    return parse_manifest(json.loads((FIXTURES / name).read_text(encoding="utf-8"))).artifacts


def test_no_change_no_candidate():
    base = _load("manifest.base.json")
    res = compute_drift(base, base)
    assert res.candidates == []


def test_cosmetic_change_is_cosmetic_low():
    base = _load("manifest.base.json")
    cosmetic = _load("manifest.cosmetic.json")
    res = compute_drift(base, cosmetic)
    assert len(res.candidates) == 1
    assert res.candidates[0].change_type == "cosmetic"
    assert res.candidates[0].severity == "low"


def test_numeric_change_critical_with_values():
    base = _load("manifest.base.json")
    num = _load("manifest.numeric-change.json")
    res = compute_drift(base, num)
    assert len(res.candidates) == 1
    c = res.candidates[0]
    assert c.change_type == "numeric"
    assert c.severity == "critical"
    assert c.detail["oldValue"] == 90.0
    assert c.detail["newValue"] == 60.0


def test_description_change_is_definition_changed_high():
    base = _load("manifest.base.json")
    desc = _load("manifest.description-change.json")
    res = compute_drift(base, desc)
    assert len(res.candidates) == 1
    c = res.candidates[0]
    assert c.change_type == "definition_changed"
    assert c.severity == "high"
    assert "90 days" in c.detail["oldDescription"]
    assert "60 days" in c.detail["newDescription"]
