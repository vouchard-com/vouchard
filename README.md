# Vouchard (Self-Hosted & BYO-LLM)

Verification layer for AI-written dbt documentation. Turn every `schema.yml` description into an owned, dated, verified claim — and flag it the moment the SQL or definition changes.

## Self-Hosting with Docker Compose

Run the full stack (Postgres + Python Core Service + Next.js Dashboard) with one command:

```bash
docker compose up -d --build
```

Open `http://localhost:3000`.

### Sign-In (Self-Hosted)
- **Without SMTP/Resend**: leave `RESEND_API_KEY` empty — magic-link URLs print directly to `docker compose logs -f app`.
- **With Resend**: set `RESEND_API_KEY` and `EMAIL_FROM` in your environment before `docker compose up`.

### BYO-LLM Configuration
- **Dashboard**: Go to **Settings** (`/settings`) and enter your Anthropic, OpenAI, or Ollama key/model.
- **CLI (`vow`)**:
  ```bash
  pip install ./oss
  export VOUCHARD_LLM_PROVIDER=anthropic   # or openai | ollama
  export VOUCHARD_LLM_KEY=sk-ant-...
  vow extract --from docs/prd.md --out claims/
  ```
