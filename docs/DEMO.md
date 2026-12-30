# Demo walkthrough

1. `docker compose up -d`
2. Copy `.env.example` to `.env.local`
3. `npm run db:migrate` → `npm run db:seed` → `npm run db:embed`
4. `npm run dev`

## Journey

1. Home → search `fruity pour over mornings`
2. Open **Ethiopian Yirgacheffe** PDP → **Similar** + **Goes well with** (AI complements)
3. Add to cart → checkout with email → place order
4. **Orders** → view detail → cancel (stock restored)

## API smoke

```http
GET /api/search?q=warm+camping+coffee
GET /api/products/ethiopian-yirgacheffe
GET /api/cart
X-Customer-Id: <uuid>
```