# Architecture Decision Records — Morning Cart (ShopStream slice)

This document records decisions that match **what is implemented in this repository** (`lib/search`, `lib/discovery`, `lib/domain`, `lib/assistant`, JSON/Postgres storage). It is not a target architecture.

**Format:** Context → Options considered → Decision → Trade-offs.

---

## ADR-001: Product embeddings — representation and storage

### Context

Shoppers need natural-language search and meaning-based discovery. Products must be converted into vectors, persisted with catalog data, and queried at runtime without re-embedding the full catalog on every request.

### Options considered

| Option | Summary |
|--------|---------|
| **A. Online-only embeddings** | Embed query + product text on every search/PDP. Simple schema, high latency and API cost. |
| **B. Precomputed vectors in Postgres (pgvector)** | Store `embedding` on `products`; batch job at seed/index time; query with `<=>` / cosine distance. |
| **C. Separate vector DB (e.g. Qdrant)** | Clean separation of search index from OLTP. Extra service and sync. |
| **D. No real semantics (keyword only)** | FTS/ILIKE only. No NL quality for paraphrases. |

### Decision

- **Document text:** `catalogDocument()` concatenates title, description, category, and tags (`lib/search/embedder.ts`). Used for catalog embeddings at index time.
- **Complement query text:** Per-product `complement_query_text` or `complementQueryTemplate()`; embedded into **`complement_embedding`** (separate from catalog embedding) for “goes well with” retrieval.
- **Provider:** OpenAI `text-embedding-3-small` when `OPENAI_API_KEY` is set; otherwise **deterministic local hash embeddings** (same dimension as `EMBEDDING_DIMENSIONS`, default 1536) for local dev without API keys.
- **Storage:**
  - **Postgres mode:** `products.embedding` and `products.complement_embedding` as `vector(1536)`; written by `npm run db:embed` / `lib/search/vector-index.ts`.
  - **JSON mode:** Vectors live on product records in `data/state.json`, populated by `npm run db:json-init`; retrieval uses in-memory cosine similarity (`in-memory-product-search.ts`).
- **Indexing boundary:** Embedding calls stay in `embedder.ts` and scripts; API routes do not call OpenAI for catalog rows on read path except complement fallback when `complement_embedding` is missing.

### Trade-offs

| Advantages | Disadvantages / limitations |
|------------|----------------------------|
| One product row holds merchandising + vectors (Postgres) or one file (JSON). | Hash embeddings are weak; demos need OpenAI for realistic semantic quality. |
| Complement vectors decouple “similar SKU” from “pairing intent”. | Re-index required when copy or complement template changes. |
| Local hash path works offline. | pgvector dimension must match model; mismatches break index/search. |

---

## ADR-002: Search strategy — semantic, keyword, and hybrid

### Context

Users type free-text queries. Results must rank by meaning when possible, survive embedding outages, and avoid nonsense matches (e.g. unrelated queries returning coffee SKUs).

### Options considered

| Option | Summary |
|--------|---------|
| **Keyword only** | Postgres `tsvector` / ILIKE or in-memory token match. Fast, literal. |
| **Semantic only** | Embed query → k-NN on product embeddings. Good paraphrases; false positives without thresholds. |
| **Hybrid fusion (RRF / weighted)** | Merge keyword + vector ranks in one list. More tuning, better ecommerce relevance at scale. |
| **Semantic primary + keyword guardrails + degraded fallback** | Semantic path default; keyword for confidence gating and outage fallback. |

### Decision

All catalog search goes through **`searchProducts()`** (`lib/search/search-service.ts`) — not raw SQL in routes.

**Happy path (semantic):**

1. Embed query (`embedText`).
2. Retrieve top-k by vector (`queryByEmbedding`, limit 12).
3. In parallel, compute **strong keyword** product ids (title / category / tags only — not description-only mentions) via `strongKeywordMatchIds()` (`lib/search/keyword-match.ts`).
4. **Relevance gate** (`lib/search/relevance.ts`):
   - If there are semantic hits but **no** strong keyword match and top score &lt; `SEARCH_MIN_SCORE` (default **0.62**) → return **empty** results (e.g. “brush”).
   - Else filter: keep rows with strong keyword match **or** score ≥ threshold; sort by score.
5. Response `mode: "semantic"`.

**Degraded path (keyword):**

- If embedding provider throws **`EmbedderUnavailable`** (OpenAI configured but failing), run **`searchByKeyword`** and return `mode: "keyword"` with scores null.
- Keyword implementation: Postgres `plainto_tsquery` + `ts_rank` + ILIKE on title/description (`keyword-index.ts`); JSON mode uses token/substring scoring on title, description, category, tags.

This is **not** full hybrid rank fusion; keyword influences **filtering and fallback**, not a merged relevance score.

### Trade-offs

| Advantages | Disadvantages / limitations |
|------------|----------------------------|
| Clear ADR story: semantic-first, keyword when broken. | No RRF; keyword-strong products can appear in semantic top-k even with low vector score. |
| Strong-keyword rule reduces “milk matched because description says coffee”. | Description-only keyword matches only appear in degraded keyword mode. |
| Threshold kills irrelevant semantic-only noise. | Threshold tuning (`SEARCH_MIN_SCORE`) is environment-specific. |

---

## ADR-003: Related products — similar and complementary

### Context

Product detail pages need two strips: **Similar** (substitutes/alternatives) and **Goes well with** (cross-sell). Search must not duplicate PDP discovery; strategies differ (same kind vs pairing).

### Options considered

| Option | Summary |
|--------|---------|
| **Rule-based category mapping** | Static map: e.g. `coffee` → allow `brewing`, `drinkware`, `dairy-alt`. |
| **Embedding similarity only** | k-NN on product embedding for both strips. Complements collide with similar (another bag of beans). |
| **Runtime LLM recommendations** | Model picks SKUs per PDP. Flexible, costly, non-deterministic, harder to test. |
| **Hybrid retrieval (chosen)** | Different retrieval per strip + rules + fallbacks; **no runtime LLM** on PDP. |

### Decision

**`DiscoveryService`** (`lib/discovery/discovery-service.ts`) serves `GET /api/products/[slug]` related payload.

**Similar**

- k-NN on the pivot’s **`embedding`** (same space as catalog search), top 8, exclude self.
- Pure embedding similarity; no category filter.

**Complements (hybrid ladder)**

1. **Primary:** Retrieve with pivot’s **`complement_embedding`** (or embed complement query at runtime if missing) → top 20 by vector distance.
2. **Guardrails** on candidates (`complement-guardrails.ts`):
   - **Category allow-list** from `complement-categories.json` (rule-based).
   - **Anti-similar:** drop if cosine similarity to pivot ≥ **0.92** (avoid duplicate beans).
   - Exclude ids already in Similar strip; cap **6** complements.
3. **Fallback 1:** Keyword query `"${title} accessories pair with"` + same guardrails.
4. **Fallback 2:** Seed **`complement_product_ids`** from catalog (`complement_slugs` at bootstrap) + guardrails.

**Post-processing:** Remove complement ids from Similar list; optional Redis cache `related:v1:{slug}` (15 min) — caches strips, **not** stock.

**Explicitly not implemented:** Runtime LLM reranking or chat-driven PDP recommendations.

### Trade-offs

| Advantages | Disadvantages / limitations |
|------------|----------------------------|
| Similar/complement intents stay separated. | Allow-list must be maintained for new categories. |
| Deterministic, testable (see `vitest` guardrail tests). | Vector quality still depends on embedding provider. |
| Seed ids guarantee demo-friendly pairings. | Cached related data can be stale vs stock (stock read elsewhere at checkout). |

---

## ADR-004: Order transactions — stock, consistency, failure

### Context

Placing an order must validate stock, decrement inventory, persist immutable line snapshots, and clear the cart without double-selling under concurrency. Cancelling must restore stock. Scope is `placed` | `cancelled` only (no payments).

### Options considered

| Option | Summary |
|--------|---------|
| **Optimistic UI, no transactions** | Race conditions on stock. |
| **Single DB transaction with row locks** | `BEGIN` → lock products → check → decrement → insert order → `COMMIT`. |
| **Reservation / hold pattern** | Separate stock holds with TTL. Heavier; deferred. |
| **Idempotent place with client token** | `Idempotency-Key` prevents duplicate submits. Not built in v1. |

### Decision

**Domain entry:** `placeOrder(customerId, email)` and `cancelOrder(publicId, customerId)` in `lib/domain/order-service.ts`. REST and assistant call these — not duplicate logic in routes.

**Stock check**

- **Postgres:** Inside one transaction, for each cart line: `SELECT stock ... FOR UPDATE`, compare to `qty`. Collect all shortages; if any, **`ROLLBACK`** and throw **`InsufficientStockError`** with per-slug details (HTTP 409).
- **JSON mode:** Read cart from `data/state.json`, validate stock in memory, then **`updateJsonState()`** single callback: decrement product stocks, append order, delete cart key — one atomic write to the file.

**Order write**

- Insert order header (`public_id`, `customer_id`, `email`, `status`, `subtotal_cents`) and **order_lines** with **price snapshots** at place time.
- `public_id` generated (`ORD-` + nanoid-style alphabet); unique constraint on Postgres.

**After success**

- **Clear cart** for `customer_id` (same transaction / same JSON update).

**Cancel (`placed` → `cancelled`)**

- Lock order row (`FOR UPDATE` in Postgres); verify status and `customer_id`; increment stock per line; set `cancelled`.

**Duplicate orders**

- **Not prevented** by idempotency keys. Double-click or retry can create two orders if both pass stock checks. Mitigation left to UI (disable button) and future `Idempotency-Key` header.

**Failure behavior**

| Failure | Behavior |
|---------|----------|
| Empty cart | `empty_cart` error (400). |
| Insufficient stock | Full order rejected; no partial place; stock unchanged. |
| DB / JSON write error | Transaction rolled back or file not written. |
| After commit | Cart cleared; order visible on list/get. |

**Cart validation before place:** `replaceCart` also checks stock on PUT; place re-checks under locks for race safety (Postgres).

### Trade-offs

| Advantages | Disadvantages / limitations |
|------------|----------------------------|
| Postgres path is textbook transactional inventory. | JSON file is single-writer; not for multi-instance production. |
| Single service layer for UI + assistant. | No idempotency; duplicate submits possible. |
| Cancel restocks in one transaction. | No partial shipments / multi-warehouse. |

---

## ADR-005 (optional): Chat architecture — LangGraph assistant

### Context

Optional shopping assistant: natural language search, cart changes, checkout with **explicit human approval** before charge-free “place order”. Must reuse existing domain services and not bypass stock or cart rules.

### Options considered

| Option | Summary |
|--------|---------|
| **Ad-hoc `/api/chat` with if/else** | Fast prototype; brittle multi-step flows. |
| **Single LLM pass with JSON “actions”** | No checkpointing; hard to resume after confirmation. |
| **LangGraph (or similar) state machine** | Tool loops, checkpoints, **`interrupt()`** for HITL. |
| **Separate Python orchestrator** | Common in ML teams; splits stack from Next.js monolith. |

### Decision

- **Stack:** LangGraph.js (`@langchain/langgraph`) inside **`lib/assistant/`**, enabled only when `ASSISTANT_ENABLED` and `OPENAI_API_KEY` (`lib/assistant/config.ts`).
- **Graph:** `agent` (ChatOpenAI + tools) → `tools` → loop; **`request_place_order`** routes to **`confirm`** node.
- **Tools** call existing **`searchProducts`**, cart helpers wrapping **`cart-service`**, not HTTP to self.
- **Human-in-the-loop:** `confirm` node calls **`interrupt({ kind: "place_order", email, cart })`**. UI (`/assistant`) calls **`POST /api/assistant/resume`** with `{ approved, email }`; on approve, graph calls **`placeOrder()`** (`executePlaceOrder`).
- **Context:** `MessagesAnnotation` + `customerId` in graph state; **`MemorySaver`** checkpointer (in-memory per process) keyed by `thread_id`.
- **Intent:** No separate intent classifier — the chat model chooses tools from the system prompt.

**Why LangGraph over a simpler in-route Python/TS script:** Confirm-gated place order needs **pause, persist thread state, and resume** after UI action. LangGraph’s `interrupt` + `Command({ resume })` matches that without custom pause storage. A one-shot completion API would duplicate state handling.

### Trade-offs

| Advantages | Disadvantages / limitations |
|------------|----------------------------|
| Same order/stock rules as REST. | Requires OpenAI chat; storefront search still works without it. |
| Clear separation (`lib/assistant/*`); core storefront unchanged. | In-memory checkpoints lost on server restart / scale-out. |
| Testable tool boundaries. | Extra dependencies and latency vs static UI. |

---

## Cross-cutting (brief)

| Topic | Decision |
|-------|----------|
| **Storage modes** | `STORAGE=json` (default without `DATABASE_URL`) or `STORAGE=postgres` + pgvector. Same services, different repositories/index adapters. |
| **Identity** | Browser `customer_id` in `localStorage`; APIs use `X-Customer-Id` (UUID). No passwords. |
| **Cache** | Optional Redis for related strips only; stock always from source of truth at place order. |

---

## Related docs

- [docs/DEMO.md](./DEMO.md) — demo script  
- [docs/ASSISTANT.md](./ASSISTANT.md) — assistant setup and API  