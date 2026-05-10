# Event-Driven E-Commerce Backend

A production-style microservices backend that simulates how real e-commerce platforms (Amazon, Flipkart, Swiggy) handle orders end-to-end — built to demonstrate **distributed systems, event-driven architecture, and polyglot persistence** .

Six Node.js services communicate over **Kafka** events, each owns its own database, and the entire stack boots with one command.

---

## Tech Stack

| Layer | Tech |
|---|---|
| **Language / Framework** | Node.js 20, Express |
| **Datastores** | PostgreSQL 16 (auth, orders, payments) · MongoDB 7 (product catalog) · Redis 7 (cache + rate limit) |
| **Event bus** | Kafka (via [Redpanda](https://redpanda.com/)) — `kafkajs` client |
| **Containerization** | Docker, Docker Compose, multi-stage builds, non-root containers, healthchecks |
| **Auth** | JWT access tokens + sha256-hashed refresh tokens with rotation |
| **Other** | Mongoose, `pg` with connection pooling, `ioredis`, `http-proxy-middleware`, helmet, bcrypt |

---

## Architecture

```mermaid
flowchart LR
  Client([Client])
  GW[Gateway<br/>:4000]

  subgraph Services
    Auth[Auth<br/>:4001]
    Prod[Product<br/>:4002]
    Order[Order<br/>:4003]
    Pay[Payment<br/>:4004]
    Notif[Notification<br/>:4005]
  end

  subgraph Data
    PG[(PostgreSQL)]
    Mongo[(MongoDB)]
    Redis[(Redis)]
    Kafka[[Kafka<br/>Redpanda]]
  end

  Client -->|HTTPS| GW
  GW -->|/api/auth| Auth
  GW -->|/api/products| Prod
  GW -->|/api/orders| Order

  Auth --- PG
  Auth --- Redis
  Prod --- Mongo
  Prod --- Redis
  Order --- PG
  Pay --- PG

  Order -- publishes order.created --> Kafka
  Kafka -- consumes order.created --> Pay
  Kafka -- consumes order.created --> Notif
  Pay -- publishes payment.success/failed --> Kafka
  Kafka -- consumes payment.* --> Order
  Kafka -- consumes payment.* --> Notif
```

**Two communication patterns**:
- **Sync HTTP** for queries that need an immediate answer (Order calls Product to validate price/stock at order time).
- **Async Kafka events** for everything else (downstream effects of an order).

---

## The Saga (choreography pattern)

```mermaid
sequenceDiagram
  autonumber
  participant C as Client
  participant GW as Gateway
  participant O as Order
  participant P as Product
  participant K as Kafka
  participant Pay as Payment
  participant N as Notification

  C->>GW: POST /api/orders
  GW->>O: proxy
  O->>P: GET /api/products/:id (validate price + stock)
  P-->>O: product details
  O->>O: BEGIN tx → INSERT order + items → COMMIT
  O->>K: publish order.created (after commit)
  O-->>C: 201 { status: PENDING }

  K-->>Pay: order.created
  Pay->>Pay: simulate payment, INSERT payment (UNIQUE on order_id)
  Pay->>K: publish payment.success or payment.failed

  K-->>O: payment.*
  O->>O: UPDATE orders SET status WHERE id=$1 AND status='PENDING'

  K-->>N: order.created, payment.*
  N->>N: log mock email (no DB)
```

No central coordinator — each service reacts to events and emits its own. This is **choreography saga**, the pattern Netflix and Uber use at scale.

---

## Quick Start

**Prerequisites**: Docker Desktop running, ports 4000–4005, 5432, 6379, 9092, 27017 free.

```bash
git clone <this-repo>
cd ecommerce-backend
docker compose up -d --build
```

That's it. After ~30s, all 10 containers are healthy. Verify:

```bash
docker compose ps
curl http://localhost:4000/health
```

### Take the system for a spin

```bash
# 1. Sign up
curl -X POST http://localhost:4000/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"email":"demo@example.com","password":"securepass123","name":"Demo"}'
# → { user, accessToken, refreshToken }

TOKEN="<paste accessToken>"

# 2. Create a product
curl -X POST http://localhost:4000/api/products \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"name":"Wireless Mouse","price":29.99,"stock":100,"category":"electronics"}'
# → { product: { id, slug, ... } }

PID="<paste product.id>"

# 3. Place an order  (publishes order.created → triggers the saga)
curl -X POST http://localhost:4000/api/orders \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"items\":[{\"productId\":\"$PID\",\"quantity\":2}]}"
# → { order: { id, status: "PENDING", total: 59.98 } }

OID="<paste order.id>"

# 4. Wait ~2s, then check status — Kafka events have flowed through
curl http://localhost:4000/api/orders/$OID -H "Authorization: Bearer $TOKEN"
# → { order: { status: "PAID", ... } }
```

**Observe the saga live:**

```bash
# Mock emails the notification service "sent"
docker logs -f ecom-notification

# Stream Kafka events as they happen
docker exec ecom-redpanda rpk topic consume order.created payment.success payment.failed

# Inspect each service's database
docker exec -it ecom-postgres psql -U ecom -d ecom_orders
docker exec -it ecom-mongo mongosh ecom_products -u ecom -p ecom_dev_password
docker exec -it ecom-redis redis-cli
```

---

## Services

| Port | Service | Database | Role |
|---|---|---|---|
| 4000 | **gateway** | – | Reverse-proxy, request-id injection |
| 4001 | **auth** | PostgreSQL `ecom_auth` | JWT issue/verify, refresh-token rotation, login rate limit (Redis) |
| 4002 | **product** | MongoDB `ecom_products` | Catalog CRUD, cache-aside reads (Redis) |
| 4003 | **order** | PostgreSQL `ecom_orders` | Place orders, publish events, consume payment results |
| 4004 | **payment** | PostgreSQL `ecom_payments` | Consume `order.created`, simulate payment, publish result |
| 4005 | **notification** | – | Consume all topics, log mock emails (pure consumer) |

Plus infra: PostgreSQL, MongoDB, Redis, Redpanda (Kafka).

---

## Concepts demonstrated

This section doubles as my interview cheat sheet for the project.

<details>
<summary><strong>Distributed systems & events</strong></summary>

- **Choreography saga** — each service reacts to events and emits new ones; no central orchestrator
- **Publish-after-COMMIT** — events emitted only after the database transaction succeeds (no ghost events for orders that were never persisted)
- **Idempotent consumers** — UNIQUE constraint on `payments.order_id` + conditional `UPDATE orders WHERE status='PENDING'` make duplicate Kafka deliveries safe
- **Idempotent producer** — `kafkajs` `idempotent: true` ensures no duplicate messages even on retry
- **Message keying** — each event uses `orderId` as the Kafka key, so all events about the same order land on the same partition (preserves causal order)
- **Consumer groups** — each service has its own group ID, so all services see every event (vs. load-balancing within a group)
</details>

<details>
<summary><strong>Database design</strong></summary>

- **Database-per-service** — three independent Postgres databases (`ecom_auth`, `ecom_orders`, `ecom_payments`) initialized via a single `init.sql` using `\c` to switch DBs
- **Polyglot persistence** — Postgres for transactional data with strong consistency, MongoDB for flexible product attributes, Redis for hot reads
- **Denormalized order items** — `order_items` stores `product_name` and `unit_price` at the time of purchase, so reprices/renames don't rewrite history
- **Indexes** — UNIQUE on email, slug, and refresh-token hash; secondary indexes on category, status, user_id
</details>

<details>
<summary><strong>Auth & security</strong></summary>

- **JWT access tokens** (15min) — stateless, verified by signature
- **Refresh tokens** — 32-byte random, sha256-hashed before persisting (DB leak doesn't expose live tokens), rotated on every `/refresh`, revoked on `/logout`
- **bcrypt password hashing** — 10 rounds, intentionally slow against brute force
- **Rate limiting** on `/login` — 5 attempts / 15 min / IP via Redis `INCR + EXPIRE`, returns 429 with `Retry-After`
- **Helmet, CORS, fail-fast env validation, non-root containers, no `passwordHash` in API responses**
</details>

<details>
<summary><strong>Caching</strong></summary>

- **Cache-aside pattern** in product service — read checks Redis, falls back to MongoDB on miss, populates with TTL 60s
- **Invalidate, don't update** — PATCH/DELETE drops the cache key (stale-data bugs are easier to introduce when you try to keep cache in sync)
- **Two-key strategy** — products are cached by both `id` and `slug` so either lookup is a hit
- **`X-Cache: HIT/MISS` header** for observability
- **Fail-open** — if Redis is down, the cache layer logs and falls through to the DB instead of breaking requests
</details>

<details>
<summary><strong>Operational concerns</strong></summary>

- **Multi-stage Dockerfiles** — install full deps in `deps` stage, copy only `node_modules` + source into the `runner` stage. ~210MB images.
- **Healthchecks** for every service (`HEALTHCHECK` in Dockerfile + Compose)
- **Ordered startup** — `depends_on: condition: service_healthy` means Postgres/Mongo/Redpanda must be ready before app services start
- **Graceful shutdown** — SIGTERM/SIGINT handlers drain HTTP, disconnect Kafka producers/consumers, close DB pools
- **Layered architecture** — controller → store; swapping in-memory Map for Postgres in the auth service required only changing one file
- **Connection pooling** for Postgres (`pg.Pool`, max 10) and Mongoose (`maxPoolSize: 10`)
- **Request-ID propagation** — gateway generates `X-Request-Id`, forwards via header to backends, echoes in responses
</details>

---

## API reference (via gateway)

<details>
<summary><strong>Auth</strong></summary>

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/auth/signup` | – | Create user, returns access + refresh token |
| POST | `/api/auth/login` | – | Returns access + refresh token (rate-limited) |
| POST | `/api/auth/refresh` | – | Exchange refresh token (rotates: old token revoked) |
| POST | `/api/auth/logout` | – | Revoke a refresh token |
| GET | `/api/auth/me` | JWT | Current user |
</details>

<details>
<summary><strong>Products</strong></summary>

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/products?category=&q=&minPrice=&maxPrice=&page=&limit=` | – | List with filters and pagination |
| GET | `/api/products/:idOrSlug` | – | Lookup by id or slug (cached) |
| POST | `/api/products` | JWT | Create product |
| PATCH | `/api/products/:id` | JWT | Update (invalidates cache) |
| DELETE | `/api/products/:id` | JWT | Delete (invalidates cache) |
</details>

<details>
<summary><strong>Orders</strong></summary>

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/orders` | JWT | Place order — validates with Product service, persists, publishes `order.created` |
| GET | `/api/orders` | JWT | List my orders |
| GET | `/api/orders/:id` | JWT | Get order with items |
</details>

---

## Kafka topics

| Topic | Producer | Consumers | Schema |
|---|---|---|---|
| `order.created` | order | payment, notification | `{ orderId, userId, status, total, currency, items[], occurredAt }` |
| `payment.success` | payment | order, notification | `{ paymentId, orderId, amount, currency, occurredAt }` |
| `payment.failed` | payment | order, notification | `{ paymentId, orderId, amount, currency, reason, occurredAt }` |

All messages: `key = orderId`, JSON value, `content-type: application/json` header. Idempotent producer with retries.

**Payment failure simulation**: `payment` service fails any order with `total >= 1000`. Adjust via `PAYMENT_FAILURE_THRESHOLD` env var.

---

## Project structure

```
ecommerce-backend/
├── docker-compose.yml          # 10 services, 4 named volumes
├── infra/
│   ├── postgres/init.sql       # 3 databases bootstrapped on first run
│   └── mongo/init.js           # users, indexes, collections
└── services/
    ├── gateway/                # Express + http-proxy-middleware
    ├── auth/                   # Postgres + Redis (rate limit)
    ├── product/                # MongoDB + Redis (cache)
    ├── order/                  # Postgres + Kafka (producer + consumer)
    ├── payment/                # Postgres + Kafka (consumer + producer)
    └── notification/           # Kafka (consumer only)
```

Each service follows the same layered structure:

```
service/
├── Dockerfile                  # multi-stage, non-root, healthcheck
├── .dockerignore
├── package.json
└── src/
    ├── server.js               # entry point + graceful shutdown
    ├── config/                 # env validation, DB/Redis/Kafka clients
    ├── controllers/            # request handlers
    ├── routes/                 # URL → controller wiring
    ├── middleware/             # auth, error handler, rate limit
    ├── store/  or  models/     # data layer (swappable)
    └── kafka/                  # producer + consumer modules
```

---

## Configuration

All services read from `.env` files. Each service has a `.env.example` showing required keys.

Key environment variables (configured in `docker-compose.yml`):

| Var | Used by | Default |
|---|---|---|
| `JWT_SECRET` | auth, product, order | `dev_super_secret_change_in_prod_2026` |
| `JWT_EXPIRES_IN` | auth | `15m` |
| `REFRESH_TOKEN_TTL_DAYS` | auth | `7` |
| `BCRYPT_ROUNDS` | auth | `10` |
| `LOGIN_RATE_LIMIT_MAX` | auth | `5` |
| `LOGIN_RATE_LIMIT_WINDOW_SEC` | auth | `900` |
| `CACHE_TTL_SEC` | product | `60` |
| `KAFKA_BROKERS` | order, payment, notification | `redpanda:29092` (in-network) |
| `PAYMENT_FAILURE_THRESHOLD` | payment | `1000` |
| `PRODUCT_SERVICE_URL` | order | `http://product:4002` |

---

## Useful commands

```bash
docker compose up -d --build                # bring up everything
docker compose ps                           # status
docker compose logs -f order                # tail one service
docker compose down                         # stop, KEEP data
docker compose down -v                      # stop and WIPE volumes (destroys all data)

docker exec ecom-redpanda rpk topic list                       # list Kafka topics
docker exec ecom-redpanda rpk topic consume order.created      # tail events
docker exec ecom-redis redis-cli MONITOR                        # watch every Redis op live
docker exec ecom-redis redis-cli KEYS "*"                       # all current keys

docker exec -it ecom-postgres psql -U ecom -d ecom_auth         # interactive Postgres
docker exec -it ecom-mongo mongosh ecom_products -u ecom -p ecom_dev_password
```

---

## Tests

19 integration + end-to-end tests under `tests/` that hit the running stack via the gateway:

```bash
docker compose up -d --build       # stack must be running
cd tests
npm install
npm test                           # all 19 tests, ~2 seconds
```

| File | Coverage |
|---|---|
| `auth.test.js` | signup, duplicate-email 409, validation 400, login (correct + wrong-password), `/me` (with/without/bad token), refresh-token rotation, logout revocation |
| `product.test.js` | public list, JWT-protected create, slug auto-gen, **cache MISS → HIT → invalidate-on-update → MISS**, 404 |
| `saga.test.js` | **SUCCESS path** (place order → poll until PAID), **FAILURE path** (high total → FAILED), order ownership 403 |

`global-setup.js` flushes Redis rate-limit keys before tests run so the suite is deterministic.

```text
Test Suites: 3 passed, 3 total
Tests:       19 passed, 19 total
Time:        ~2 s
```

## Roadmap

What I'd add to make this production-grade:

- [ ] **Dead Letter Queue** topic + consumer retry/backoff so a poison message can't block a partition
- [ ] **Migrations** with `node-pg-migrate` (currently relies on init.sql + volume reset)
- [ ] **Structured logging** (pino) with `x-request-id` in every log line, propagated through Kafka headers for full async tracing
- [x] **Integration + saga tests** with Jest (see `tests/`)
- [ ] **More tests** — unit tests for util modules, contract tests against Kafka schemas
- [ ] **Observability** — Prometheus metrics + Grafana dashboards (request rate, p95 latency, Kafka consumer lag)
- [ ] **Secrets management** — currently env vars in compose; in production: AWS Secrets Manager / Vault
- [ ] **TLS** at the gateway, mTLS between services in production

---

## Why this project

I built this to demonstrate end-to-end backend skills that are hard to show with a single CRUD app:

- Designing **service boundaries** and choosing the right communication pattern (sync HTTP vs. async events)
- Wiring up the **saga pattern** correctly, including the subtleties (publish-after-commit, idempotent consumers, rotation)
- **Operating** a multi-service system locally with Docker Compose and healthcheck-based ordering
- Reasoning about **trade-offs** — DB-per-service vs shared, JWT vs session, choreography vs orchestration, cache invalidation strategies



