# Example claim and drift output

## Example claim (`claims/C-1001.claim.yaml`)

```yaml
claim_id: C-1001
statement: Active customer = ordered in last 90 days
owner: ram@example.com
last_verified_at: 2026-11-20
depends_on:
  - external_id: model.fct_orders
```

## Example drift output

```text
Vouchard drift report
1 claim(s) need review · 0 cosmetic ignored

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
1. CRITICAL — numeric threshold changed
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Claim ID:  C-1001
Statement: Active customer = ordered in last 90 days
Model:     model.fct_orders
Column:    days_since_order
Old:       90
New:       60
Meaning:   SQL value changed; claim is STALE until owner re-verifies.
Owner:     ram@example.com
Last verified: 2026-11-20
Action:    vow verify C-1001
```

If no local claims match, Vouchard says so and suggests `vow ingest` first.
Cosmetic changes (formatting/tags/meta) are counted in one summary line, not listed.
JSON output (`--json`) is unchanged for CI.
