<p>
  <img src="docs/logo.png" alt="Vouchard" width="48" />
</p>

# Vouchard

**The verification layer for AI-written dbt documentation.**  
Turn every `schema.yml` description into an owned, dated, verified claim — and flag it the moment the SQL or definition under it changes.

---

## What Vouchard Does

AI coding assistants and dbt generators make it effortless to populate `schema.yml` descriptions, but nobody knows which descriptions are still true six months later. When a `WHERE` clause threshold changes (`90` days → `60` days) or a model description is rewritten, documentation silently drifts from reality.

Vouchard solves this by turning documentation into **verifiable claims**:

```text
schema.yml / PR diff ──► draft claims ──► human approves (vouches)
                                                │
                                                ▼
                     dbt model or description changes ──► claim goes STALE
                                                │
                                                ▼
                                    owner verifies (one click / vow verify)
                                                │
                                                ▼
                           last_verified_at = now() · event logged · FRESH
```

### Key Capabilities
- **Zero-Authoring Onboarding (`schema.yml` → Drafts)**: Ingest existing dbt `schema.yml` model and column descriptions into draft claims, ready for human approval.
- **AST-Based SQL & Definition Drift (`sqlglot`)**: Hashes SQL semantics (`canonical`, `schema`, `logic`, `dep`), `meta`/`tags`, and `description` separately:
  - Formatting-only SQL edits → **ignored** (zero false alarms).
  - Tag/meta-only edits → **auto-verified** as `cosmetic`.
  - Numeric threshold changes (`90 → 60`) → flagged **`CRITICAL` (`numeric_changed`)**.
  - Description-only edits → flagged **`HIGH` (`definition_changed`)**, never auto-verified.
- **Conflict Detection (Rules-Only)**: Detects mismatches between a claim's stated numbers (e.g., `"last 90 days"`) and the underlying SQL (`days_since_order <= 60`), surfacing a resolution dialog on verify.
- **Freshness SLOs**: Tracks `last_verified_at` against per-claim SLOs (`fresh` → `stale` → `expired`), with optional auto-retirement.
- **BYO-LLM (Optional)**: Bring your own **Anthropic**, **OpenAI**, or **Ollama** key to extract draft claims from PRDs/docs (`vow extract`). The deterministic core works with **zero LLM**.
- **Two-Lane GitHub Actions**:
  - `lint-action` (pre-merge gate): fails PRs on malformed claims or broken `depends_on` references.
  - `drift-action` (post-merge sensor): detects drift after merge and notifies owners without blocking PR authors.

---

## Self-Hosting Quickstart (Docker Compose)

Run the full stack (**Postgres 16** + **FastAPI Core Service** + **Next.js Dashboard**) with one command:

```bash
git clone https://github.com/vouchard-com/vouchard.git
cd vouchard
docker compose up -d --build
```

Open **`http://localhost:3000`**.

### Authentication & Email
- **Local / No-SMTP**: Leave `RESEND_API_KEY` empty — magic-link sign-in URLs print directly to `docker compose logs -f app` (and **Dev Quick Sign-In** is available in non-production builds).
- **Production Email**: Set `RESEND_API_KEY`, `EMAIL_FROM`, `NEXTAUTH_URL`, and `NEXTAUTH_SECRET` in your environment before starting.

### BYO-LLM Setup
- **In the Dashboard**: Open **Settings** (`/settings`), enable BYO-Key LLM, and enter your **Anthropic**, **OpenAI**, or **Ollama** provider, model, and API key.
- **In the CLI**: Export `VOUCHARD_LLM_PROVIDER` and `VOUCHARD_LLM_KEY` (and `VOUCHARD_LLM_MODEL` / `VOUCHARD_LLM_BASE_URL` if needed).

---

## `vow` CLI Reference

Install locally from [`oss/`](oss/):

```bash
pip install ./oss
vow --help
```

| Command | Purpose |
| :--- | :--- |
| `vow init [--dir claims]` | Initialize `claims/` directory and `.vowrc.json` |
| `vow ingest --from <schema.yml> --out claims/` | Parse dbt `schema.yml` descriptions into draft `*.claim.yaml` files |
| `vow lint [dir] --manifest <manifest.json> [--json]` | Validate claim YAML files and verify `depends_on` targets exist in dbt manifest |
| `vow drift --before <manifest> --after <manifest> [--claims claims/]` | Detect and classify SQL & definition drift between two dbt manifests |
| `vow claims [--stale] [--drafts] [--json]` | List local claims and their freshness status |
| `vow verify <claim_id> [--accept-artifact] [--force] [--token <k>]` | Verify a claim locally (rewrites `last_verified_at` in YAML) or against the hosted API |
| `vow extract --from <doc.md> --out claims/ [--max 20]` | Extract draft claims from markdown/PRDs using your BYO-LLM adapter |

---

## GitHub Actions

Use the two-lane CI pattern in your dbt repository:

```yaml
# .github/workflows/vouchard-lint.yml (Pre-merge gate)
on: [pull_request]
jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: vouchard-com/vouchard/oss/action/lint-action@main
        with:
          manifest: target/manifest.json
          claims: claims
          fail-on-error: "true"
```

```yaml
# .github/workflows/vouchard-drift.yml (Post-merge sensor)
on:
  push:
    branches: [main]
jobs:
  drift:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: git show HEAD~1:target/manifest.json > /tmp/baseline.json
      - uses: vouchard-com/vouchard/oss/action/drift-action@main
        with:
          manifest: target/manifest.json
          baseline: /tmp/baseline.json
          vouchard-token: ${{ secrets.VOUCHARD_TOKEN }}
```

---

## Repository Structure

```text
vouchard/
├── oss/                        # Python OSS core, vow CLI, FastAPI service, GitHub Actions
│   ├── src/vouchard/           # spec, schema_yml, parser, sql_hash, drift, freshness, conflicts, llm/
│   ├── service/                # FastAPI HTTP wrapper + Dockerfile
│   ├── action/                 # lint-action & drift-action
│   └── tests/                  # pytest suite + dbt fixtures
├── app/                        # Self-hosted Next.js 14 dashboard + Prisma Postgres schema
│   ├── prisma/                 # schema.prisma + seed.ts
│   └── src/                    # App Router pages, components, API routes
├── docker-compose.yml          # Full-stack self-hosting (Postgres + Core + Dashboard)
└── .github/workflows/          # CI tests/builds & PyPI release workflow
```

## License

Apache 2.0 — see [LICENSE](LICENSE).
