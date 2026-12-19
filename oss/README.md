# Vouchard

The verification layer for AI-written dbt documentation. Turn every description into an owned, dated, verified claim — and flag the moment the code or description under it changes.

## Install

```bash
pip install vouchard
vow --help
```

## Quickstart

```bash
# 1. Initialize claims directory
vow init

# 2. Ingest dbt schema.yml into draft claims
vow ingest --from models/marts/fct_orders.yml --out claims/

# 3. Lint claims against dbt manifest.json
vow lint claims/ --manifest target/manifest.json

# 4. Detect semantic and definition drift
vow drift --before baseline.json --after target/manifest.json --claims claims/

# 5. Verify a claim locally
vow verify C-1042
```
