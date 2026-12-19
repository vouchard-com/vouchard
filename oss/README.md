# Vouchard

**The verification layer for AI-written dbt documentation.**  
Turn every `schema.yml` description into an owned, dated, verified claim — flag SQL and definition drift post-merge, and expose human-vouched facts to AI agents via MCP.

- **Website**: https://vouchard.com
- **Source**: https://github.com/vouchard-com/vouchard

## Install

```bash
pip install vouchard
```

## Quickstart

```bash
# 1. Configure dbt folders containing fragmented schema.yml files
vow init --paths models,docs

# 2. Ingest descriptions into draft claim files
vow ingest

# 3. Verify (vouch for) a claim locally
vow verify C-1001

# 4. Detect numeric, SQL logic, and description drift post-merge
vow drift --before baseline.json --after target/manifest.json --claims claims/

# 5. Serve verified facts to Claude / Cursor / Windsurf over stdio MCP
vow mcp --dir claims
```

## CLI Commands

| Command | Purpose |
| :--- | :--- |
| `vow init [--dir claims] [--paths models,docs]` | Initialize `claims/` and `.vowrc.json` |
| `vow ingest [--from <path>] [--out claims/]` | Scan dbt `schema.yml` files or folders into draft claims |
| `vow lint [dir] --manifest <manifest.json>` | Validate claim YAML files and model references |
| `vow drift --before <json> --after <json>` | Classify SQL (`numeric`, `logic`, `schema`) and `definition_changed` drift |
| `vow claims [--stale] [--drafts] [--json]` | List local claims and freshness SLO status |
| `vow verify <claim_id> [--accept-artifact] [--force]` | Verify a claim locally or against the self-hosted API |
| `vow extract --from <doc.md> --out claims/` | Extract draft claims from PRDs using BYO-LLM (`anthropic`, `openai`, `ollama`) |
| `vow mcp [--dir claims]` | Zero-cost local stdio MCP server exposing verified, fresh claims |

## License

Apache 2.0
