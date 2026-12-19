from pathlib import Path
from vouchard.schema_yml import parse_schema_yml

FIXTURES = Path(__file__).resolve().parent / "fixtures"


def test_model_and_column_descriptions_create_drafts():
    text = (FIXTURES / "schema.base.yml").read_text(encoding="utf-8")
    drafts = parse_schema_yml(text, file_path="models/marts/fct_orders.yml")
    assert len(drafts) == 2
    assert drafts[0].source_locator == "models/marts/fct_orders.yml#fct_orders"
    assert drafts[0].suggested_owner == "data-platform@company.com"
    assert drafts[1].source_locator == "models/marts/fct_orders.yml#fct_orders.days_since_order"


def test_malformed_yaml_returns_empty():
    assert parse_schema_yml("::: [unclosed") == []
