# Shopping assistant (LangGraph)

Optional chat that reuses the same domain layer as the REST API (`SearchService`, cart, `placeOrder`). Existing routes and services are unchanged; the assistant lives under `lib/assistant/` and `app/api/assistant/`.

## Enable

```env
OPENAI_API_KEY=sk-...
ASSISTANT_ENABLED=true
ASSISTANT_MODEL=gpt-4o-mini
NEXT_PUBLIC_ASSISTANT_ENABLED=true
```

Restart `npm run dev`, then open [/assistant](http://localhost:3000/assistant).

## Flow

1. **Agent** (GPT + tools) handles natural language.
2. **Tools**: `search_products`, `get_cart`, `add_to_cart`, `update_cart_line`, `request_place_order`.
3. **Human-in-the-loop**: `request_place_order` routes to a **confirm** node that calls LangGraph `interrupt()`. The UI shows line items and **Place order** / **Cancel**; only after approval does the graph call `placeOrder()`.

## API

| Endpoint | Body | Headers |
|----------|------|---------|
| `POST /api/assistant/chat` | `{ threadId?, message }` | `X-Customer-Id` |
| `POST /api/assistant/resume` | `{ threadId, approved, email? }` | `X-Customer-Id` |

Threads are checkpointed in-memory (`MemorySaver`) — fine for local dev; use Redis or Postgres checkpointer for production.

## Architecture

```mermaid
flowchart LR
  UI[Assistant UI] --> ChatAPI["/api/assistant/chat"]
  UI --> ResumeAPI["/api/assistant/resume"]
  ChatAPI --> Graph[LangGraph StateGraph]
  ResumeAPI --> Graph
  Graph --> Tools[Store tools]
  Tools --> Search[searchProducts]
  Tools --> Cart[cart-service]
  Graph --> Confirm[interrupt confirm]
  Confirm --> Orders[placeOrder]
```