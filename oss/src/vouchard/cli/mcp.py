"""vow mcp — zero-cost stdio MCP server exposing Vouchard-verified claims to AI tools."""

from __future__ import annotations

import json
import sys
from datetime import datetime
from pathlib import Path
from typing import Any

import typer
import yaml

from vouchard.freshness import compute_freshness


def _load_claims(claims_dir: Path) -> list[dict[str, Any]]:
    if not claims_dir.exists():
        return []
    out: list[dict[str, Any]] = []
    for f in sorted(claims_dir.glob("*.claim.yaml")) + sorted(claims_dir.glob("*.claim.yml")):
        try:
            data = yaml.safe_load(f.read_text(encoding="utf-8"))
        except Exception:
            continue
        if not isinstance(data, dict):
            continue
        approval = data.get("approval", "approved")
        if approval != "approved":
            continue

        slo = int(data.get("freshness_slo_days", 30))
        lva_raw = data.get("last_verified_at")
        status = "fresh"
        if lva_raw:
            try:
                lva = datetime.fromisoformat(str(lva_raw).replace("Z", "+00:00"))
                status = compute_freshness(lva, lva, slo).status
            except Exception:
                pass

        out.append(
            {
                "claim_id": data.get("claim_id") or f.stem,
                "statement": data.get("statement", ""),
                "domain": data.get("domain", ""),
                "owner": data.get("owner", ""),
                "status": status,
                "last_verified_at": lva_raw,
                "freshness_slo_days": slo,
                "depends_on": data.get("depends_on") or [],
                "source": data.get("source"),
            }
        )
    return out


def handle_mcp_request(
    req: dict[str, Any],
    claims_dir: Path,
    include_stale: bool = False,
) -> dict[str, Any] | None:
    """Handle a single JSON-RPC 2.0 MCP request."""
    method = req.get("method")
    req_id = req.get("id")

    if method == "notifications/initialized":
        return None

    if method == "initialize":
        return {
            "jsonrpc": "2.0",
            "id": req_id,
            "result": {
                "protocolVersion": "2024-11-05",
                "capabilities": {"tools": {}, "resources": {}},
                "serverInfo": {"name": "vouchard", "version": "0.1.1"},
            },
        }

    if method == "ping":
        return {"jsonrpc": "2.0", "id": req_id, "result": {}}

    if method == "tools/list":
        return {
            "jsonrpc": "2.0",
            "id": req_id,
            "result": {
                "tools": [
                    {
                        "name": "list_verified_claims",
                        "description": "List human-vouched, fresh Vouchard business/metric claims before answering data questions.",
                        "inputSchema": {
                            "type": "object",
                            "properties": {
                                "domain": {"type": "string", "description": "Optional domain filter (e.g. customer, revenue)"}
                            },
                        },
                    },
                    {
                        "name": "search_claims",
                        "description": "Search Vouchard-verified claims by keyword. Flags stale claims so AI does not trust outdated definitions.",
                        "inputSchema": {
                            "type": "object",
                            "properties": {
                                "query": {"type": "string", "description": "Keyword to match against claim statements"},
                                "domain": {"type": "string", "description": "Optional domain filter"},
                            },
                            "required": ["query"],
                        },
                    },
                    {
                        "name": "get_claim",
                        "description": "Get full details and verification metadata for a specific claim_id.",
                        "inputSchema": {
                            "type": "object",
                            "properties": {"claim_id": {"type": "string"}},
                            "required": ["claim_id"],
                        },
                    },
                ]
            },
        }

    if method == "tools/call":
        params = req.get("params") or {}
        name = params.get("name")
        args = params.get("arguments") or {}
        all_claims = _load_claims(claims_dir)
        visible = all_claims if include_stale else [c for c in all_claims if c["status"] == "fresh"]

        if name == "list_verified_claims":
            domain = args.get("domain")
            items = [c for c in visible if not domain or c["domain"] == domain]
            return _tool_ok(req_id, items)

        if name == "search_claims":
            q = str(args.get("query", "")).lower().strip()
            domain = args.get("domain")
            items = [
                c
                for c in all_claims
                if (not domain or c["domain"] == domain)
                and (q in c["statement"].lower() or q in c["domain"].lower())
            ]
            return _tool_ok(req_id, items)

        if name == "get_claim":
            cid = str(args.get("claim_id", "")).strip()
            found = next((c for c in all_claims if c["claim_id"] == cid), None)
            if not found:
                return _tool_ok(req_id, {"error": f"Claim {cid} not found"})
            return _tool_ok(req_id, found)

        return {
            "jsonrpc": "2.0",
            "id": req_id,
            "error": {"code": -32601, "message": f"Unknown tool: {name}"},
        }

    if method == "resources/list":
        return {
            "jsonrpc": "2.0",
            "id": req_id,
            "result": {
                "resources": [
                    {
                        "uri": "vouchard://claims/verified",
                        "name": "Verified Vouchard Claims",
                        "mimeType": "application/json",
                    }
                ]
            },
        }

    if method == "resources/read":
        uri = (req.get("params") or {}).get("uri")
        if uri == "vouchard://claims/verified":
            claims = [c for c in _load_claims(claims_dir) if c["status"] == "fresh"]
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {
                    "contents": [
                        {
                            "uri": uri,
                            "mimeType": "application/json",
                            "text": json.dumps(claims, indent=2),
                        }
                    ]
                },
            }
        return {
            "jsonrpc": "2.0",
            "id": req_id,
            "error": {"code": -32602, "message": f"Unknown resource: {uri}"},
        }

    if req_id is None:
        return None
    return {
        "jsonrpc": "2.0",
        "id": req_id,
        "error": {"code": -32601, "message": f"Method not found: {method}"},
    }


def _tool_ok(req_id: Any, payload: Any) -> dict[str, Any]:
    return {
        "jsonrpc": "2.0",
        "id": req_id,
        "result": {"content": [{"type": "text", "text": json.dumps(payload, indent=2)}]},
    }


def mcp_cmd(
    dir: Path = typer.Option(Path("claims"), "--dir", help="Claims directory"),
    include_stale: bool = typer.Option(
        False, "--include-stale", help="Include stale claims in list_verified_claims"
    ),
) -> None:
    """Run a local stdio MCP server exposing approved Vouchard claims to AI tools."""
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
        except json.JSONDecodeError:
            continue
        resp = handle_mcp_request(req, dir, include_stale=include_stale)
        if resp is not None:
            sys.stdout.write(json.dumps(resp) + "\n")
            sys.stdout.flush()
