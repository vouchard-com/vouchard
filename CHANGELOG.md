# Changelog

All notable changes to Vouchard will be documented in this file.

## [0.1.8] - 2026-12-20

### Added & Improved
- **OpenAI-compatible `custom` LLM provider (`llm/adapter.py`)**: `config_from_env()` now accepts `VOUCHARD_LLM_PROVIDER=custom` (or `openai-compatible`) alongside `VOUCHARD_LLM_BASE_URL` for Groq, Gemini, OpenRouter, and other OpenAI-compatible endpoints.
- **Compiled SQL parsing for Jinja macros (`parser.py`)**: `parse_manifest()` now prefers `compiled_code` (when present) for SQL hashing and numeric conflict detection while still extracting `ref()` / `source()` lineage from `raw_code`.

## [0.1.7] - 2026-12-19

### Improved
- **SQL date function extraction (`sql_hash.py`)**: Now extracts numeric thresholds from `datediff(day, ...)`, `dateadd(day, -N, ...)`, `date_add`, `date_sub`, and `INTERVAL` expressions.
- **Broader numeric fingerprint checks (`fingerprint.py`)**: Compares plain numbers (`> 1`), `$` dollar amounts, and `%` percentages against SQL numeric tokens in addition to duration units, and expands date column matching (`date`, `datediff`, `dateadd`, `interval`, `window`, `tenure`, `age`).
- **Interactive confirmation on `--accept-artifact` (`vow verify`)**: Prints a `before → after` diff and asks for confirmation before rewriting claim YAML (pass `--yes` / `-y` to skip).

## [0.1.6] - 2026-12-19

### Fixed
- Increased claim `statement` `maxLength` from `500` to `4000` characters in `claim.schema.json` (and `vow extract`) so long dbt model/cohort descriptions pass `vow lint`.

## [0.1.5] - 2026-12-19

### Fixed
- **3-part dbt `manifest.json` ID matching (`model.<project>.<model>`)**:
  - `vow lint`, `vow drift`, and `vow verify` now match both full 3-part IDs (`model.<project>.<model>`) and 2-part IDs (`model.<model>`).
  - `vow ingest` auto-detects `dbt_project.yml` `name:` (or accepts `--project <name>`) to emit 3-part `depends_on` IDs.
  - Hosted `schema.yml` ingest also links 3-part `SourceArtifact.externalId` values.

## [0.1.4] - 2026-12-19

### Fixed
- Added `readme = "README.md"` and project URLs (`vouchard.com`, GitHub) to `oss/pyproject.toml` for PyPI project page metadata.
- Updated root `README.md` to lead with `pip install vouchard`, pin GitHub Actions to `@v1`, and move local `./oss` install to Development.

## [0.1.2] - 2026-12-19

### Added
- **Multi-folder & fragmented YAML ingest**: `vow init --paths models,docs` configures `schemaYmlPaths` in `.vowrc.json`; `vow ingest` recursively scans files, directories, and globs across fragmented dbt YAML files.

## [0.1.1] - 2026-12-19

### Added
- **`vow mcp`**: Zero-cost local stdio MCP server (`list_verified_claims`, `search_claims`, `get_claim`, and `vouchard://claims/verified` resource) so AI platforms (Claude, Cursor, Windsurf, Antigravity) read human-vouched Vouchard facts before answering data questions.

## [0.1.0] - 2026-12-19

### Added
- **Claim Spec (`vouchard.spec`)**: JSON Schema (`claim.schema.json`) and `validate_claim()` for `*.claim.yaml` files.
- **Schema.yml Ingest (`vouchard.schema_yml`)**: `parse_schema_yml()` to turn dbt model and column descriptions into draft claims.
- **Manifest Parser (`vouchard.parser`)**: `parse_manifest()` extracting dbt models, tests, refs, and sources from `manifest.json`.
- **SQL Hasher (`vouchard.sql_hash`)**: `sqlglot`-based AST hasher producing 6 independent hashes (`canonical`, `schema`, `logic`, `description`, `meta`, `dep`) plus numeric literal extraction.
- **Drift Engine (`vouchard.drift`)**: Classifies changes into `numeric`, `definition_changed`, `schema`, `logic`, `dependency`, or `cosmetic`.
- **Freshness Engine (`vouchard.freshness`)**: Evaluates `last_verified_at` against per-claim SLOs (`fresh` / `stale` / `expired`).
- **Duplicate & Conflict Detection (`vouchard.duplicates`, `vouchard.conflicts`)**: Trigram similarity + rules-only `numeric_mismatch` and `cross_source` conflict detection.
- **`vow` CLI**: `init`, `ingest`, `lint`, `drift`, `claims`, `verify`, and `extract` (optional BYO-LLM).
- **GitHub Actions**: Two-lane CI (`lint-action` pre-merge gate + `drift-action` post-merge sensor).
- **Self-Hosted Dashboard (`app/` + `oss/service/`)**: Next.js 14 dashboard, FastAPI core service, and Docker Compose setup.

### Known Limits
- Deterministic core works with zero LLM; `vow extract` requires a user-supplied Anthropic, OpenAI, or Ollama key.
- No hosted billing / Stripe checkout in v0.1.0.
- Focused on dbt (`schema.yml` + `manifest.json`) — Slack, Notion, and Confluence connectors are post-MVP.
