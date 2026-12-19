from vouchard.sql_hash import hash_sql


def test_formatting_change_does_not_change_canonical_hash():
    sql1 = "SELECT id, customer_id FROM fct_orders WHERE days_since_order <= 90"
    sql2 = "select\n  id,\n  customer_id\nfrom fct_orders\nwhere days_since_order <= 90"
    h1 = hash_sql(sql1)
    h2 = hash_sql(sql2)
    assert h1.canonical_hash == h2.canonical_hash


def test_numeric_change_changes_logic_hash_and_tokens():
    h1 = hash_sql("SELECT id FROM fct_orders WHERE days_since_order <= 90")
    h2 = hash_sql("SELECT id FROM fct_orders WHERE days_since_order <= 60")
    assert h1.logic_hash != h2.logic_hash
    assert len(h1.numeric_tokens) == 1
    assert h1.numeric_tokens[0].value == 90.0
    assert h2.numeric_tokens[0].value == 60.0


def test_description_only_change_changes_description_hash():
    sql = "SELECT id FROM fct_orders"
    h1 = hash_sql(sql, description="Active if <= 90 days", meta={"owner": "a"}, tags=["core"])
    h2 = hash_sql(sql, description="Active if <= 60 days", meta={"owner": "a"}, tags=["core"])
    assert h1.description_hash != h2.description_hash
    assert h1.meta_hash == h2.meta_hash


def test_tags_only_change_changes_meta_hash_not_description():
    sql = "SELECT id FROM fct_orders"
    h1 = hash_sql(sql, description="Active if <= 90 days", tags=["core"])
    h2 = hash_sql(sql, description="Active if <= 90 days", tags=["core", "v2"])
    assert h1.meta_hash != h2.meta_hash
    assert h1.description_hash == h2.description_hash


def test_column_add_changes_schema_hash_only():
    h1 = hash_sql("SELECT id FROM fct_orders WHERE days <= 90")
    h2 = hash_sql("SELECT id, email FROM fct_orders WHERE days <= 90")
    assert h1.schema_hash != h2.schema_hash
    assert h1.logic_hash == h2.logic_hash


def test_unparseable_sql_returns_parse_failed():
    h = hash_sql("SELECT ((( FROM WHERE ???")
    assert h.parse_failed is True


def test_dbt_ref_normalized_into_dep_hash():
    h1 = hash_sql("SELECT id FROM {{ ref('stg_orders') }}")
    h2 = hash_sql("SELECT id FROM {{ ref('stg_orders_v2') }}")
    assert h1.dep_hash != h2.dep_hash


def test_datediff_and_dateadd_extract_numeric_tokens():
    h1 = hash_sql("SELECT id FROM fct_orders WHERE datediff(day, order_at, current_date) <= 90", dialect="snowflake")
    assert any(t.value == 90.0 and "day" in t.column for t in h1.numeric_tokens)

    h2 = hash_sql("SELECT id FROM fct_orders WHERE order_at >= dateadd(day, -30, current_date)", dialect="snowflake")
    assert any(t.value == 30.0 and "day" in t.column for t in h2.numeric_tokens)
