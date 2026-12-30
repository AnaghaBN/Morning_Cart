# Morning Cart — storefront slice

Semantic search, AI complement discovery, cart, and orders (no payments). Implements the **AI complements** plan.

## Prerequisites

- Node 20+
- **JSON mode (no Docker):** nothing else
- **Postgres mode:** Docker or local/cloud Postgres

## Setup — JSON mode (local test, no database)

```bash
cp .env.example .env.local
# Set STORAGE=json in .env.local (default if DATABASE_URL is unset)
npm install
npm run db:json-init
npm run dev
```

Data lives in `data/state.json` (created on first init). Reset by deleting that file and running `db:json-init` again.

## Setup — Postgres

```bash
docker compose up -d
cp .env.example .env.local
# STORAGE=postgres and DATABASE_URL=...
npm install
npm run db:migrate
npm run db:seed
npm run db:embed
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Scripts

| Script | Purpose |
|--------|---------|
| `npm run db:migrate` | Apply `lib/db/schema.sql` |
| `npm run db:seed` | Load `scripts/catalog.json` |
| `npm run db:embed` | Build catalog + complement embeddings |
| `npm test` | Unit tests (guardrails) |

## Embeddings

- With `OPENAI_API_KEY`: OpenAI `text-embedding-3-small`
- Without: deterministic local hash embeddings (dev/demo)

## Plans

- Metadata complements: `.cursor/plans/storefront_slice_final_*.plan.md`
- **This build:** AI complement retrieval — `.cursor/plans/storefront_ai_complements_*.plan.md`

See [docs/DEMO.md](docs/DEMO.md) and [docs/ADR.md](docs/ADR.md).

## Optional: LangGraph shopping assistant

Requires `OPENAI_API_KEY` and `ASSISTANT_ENABLED=true`. Chat at `/assistant` with search/cart tools and confirm-before-place-order. Details: [docs/ASSISTANT.md](docs/ASSISTANT.md).