from vouchard.parser import parse_manifest


def test_parse_manifest_prefers_compiled_code_while_keeping_refs():
    manifest = {
        "nodes": {
            "model.demo.fct_churn": {
                "resource_type": "model",
                "name": "fct_churn",
                "raw_code": "select * from {{ ref('int_sub') }} where {{ v_datediff('day', 'a', 'current_date') }} > 60",
                "compiled_code": "select * from main.int_sub where datediff('day', a, current_date) > 60",
                "columns": {"customer_id": {}},
            }
        }
    }
    res = parse_manifest(manifest)
    assert res.model_count == 1
    art = res.artifacts[0]
    assert art.refs == ["int_sub"]
    assert "datediff('day', a, current_date) > 60" in art.raw_code
