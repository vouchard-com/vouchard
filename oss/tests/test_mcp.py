import json
from datetime import datetime, timezone
from pathlib import Path

import yaml
from vouchard.cli.mcp import handle_mcp_request


def test_mcp_serves_only_approved_fresh_claims(tmp_path: Path):
    claims_dir = tmp_path / "claims"
    claims_dir.mkdir()
    now_iso = datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")

    (claims_dir / "active.claim.yaml").write_text(
        yaml.safe_dump(
            {
                "claim_id": "C-1001",
                "statement": "Active customer = placed order in last 90 days",
                "domain": "customer",
                "owner": "alice@co.com",
                "approval": "approved",
                "freshness_slo_days": 30,
                "last_verified_at": now_iso,
            }
        ),
        encoding="utf-8",
    )
    (claims_dir / "draft.claim.yaml").write_text(
        yaml.safe_dump(
            {
                "claim_id": "C-1002",
                "statement": "Unapproved AI draft claim",
                "domain": "customer",
                "owner": "alice@co.com",
                "approval": "draft",
            }
        ),
        encoding="utf-8",
    )

    init_resp = handle_mcp_request({"jsonrpc": "2.0", "id": 1, "method": "initialize"}, claims_dir)
    assert init_resp["result"]["serverInfo"]["name"] == "vouchard"

    tools_resp = handle_mcp_request({"jsonrpc": "2.0", "id": 2, "method": "tools/list"}, claims_dir)
    tool_names = [t["name"] for t in tools_resp["result"]["tools"]]
    assert "list_verified_claims" in tool_names
    assert "search_claims" in tool_names

    call_resp = handle_mcp_request(
        {
            "jsonrpc": "2.0",
            "id": 3,
            "method": "tools/call",
            "params": {"name": "list_verified_claims", "arguments": {}},
        },
        claims_dir,
    )
    items = json.loads(call_resp["result"]["content"][0]["text"])
    assert len(items) == 1
    assert items[0]["claim_id"] == "C-1001"
