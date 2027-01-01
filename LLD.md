# PICKUP — Low-Level Design (LLD)

**Repository:** `narendrareddys121-tech/6`  
**Branch:** `main`  
**Review date:** 2027-01-01

> This document is a code-oriented design and verification map. Partial/demo integrations are explicitly labelled; exact route schemas in source remain authoritative.

## 1. Code organization

| Path | Responsibility |
|---|---|
| `frontend/app/` | Next.js App Router pages/layouts |
| `frontend/components/` | React UI components |
| `frontend/services/api.ts` | Browser API/session helpers |
| `backend/src/server.ts` | Express setup, middleware, HTTP server and Socket.IO |
| `backend/src/routes/api.ts` | Versioned routes and workflow orchestration |
| `backend/src/middleware/` | Authentication, roles and rate limiting |
| `backend/src/services/` | Database, Redis, route/fare, AI, retrieval and scheduled-job services |
| `backend/src/models/` | Mongoose schemas |
| `backend/src/utils/inputSanitization.ts` | Text normalization and validation helpers |
| `prisma/schema.prisma` | PostgreSQL relational schema |
| `prisma/migrations/` | SQL migrations |
| `backend/src/tests/`, `frontend/tests/` | Automated tests |

## 2. API conventions
- Base path: `/api/v1`.
- JSON bodies except multipart uploads and streaming.
- Protected API calls use `Authorization: Bearer <access-token>`.
- Zod validates request bodies/parameters.
- Central error handling returns a stable error object, for example:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Request validation failed" } }
```

Use 400 for invalid input, 401 for unauthenticated, 403 for forbidden, 404 for missing resources, 409 for state conflicts, 413 for oversized uploads, 429 for rate limiting and 5xx for unexpected/provider errors. Verify route-specific behavior with contract tests.

### Route groups
| Group | Example paths | Access rule |
|---|---|---|
| Auth | `/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, Google OAuth | Public entry; refresh/logout validate session |
| Booking | `/bookings`, `/bookings/:id`, assign/status/cancel/location/review/invoice | Authenticated role and ownership |
| Estimate | `/maps/route`, `/fare/calculate` | Validate and rate-limit |
| Partner | `/partners/register`, available/me/availability/earnings/documents | Partner identity; admin approval |
| User | `/users/me`, profile/preferences | Own profile |
| Payment | `/payments/order`, verify/webhook | Booking ownership and provider signature |
| Support | Ticket create/list/status, notifications | Owner or admin |
| AI | `/ai/chat`, stream/RAG/evaluation routes | Authenticated; admin-only operations where applicable |
| Admin | Dashboard, users, bookings, payments, partner approval, support | ADMIN role |

## 3. Authentication and authorization

### Password registration/login
1. Validate email/password and normalize email consistently.
2. Hash passwords with bcrypt before persistence.
3. On login, compare submitted password against stored hash using bcrypt compare.
4. Issue signed access JWT containing validated user identity/role and bounded expiry.
5. Store refresh-token hash, expiry and revocation state; do not store raw refresh token.

### JWT middleware
- Extract bearer token.
- Verify signature and expiry using configured secret/key.
- Reject missing, malformed, expired or invalid tokens.
- Attach verified user identity/role to request.
- Role middleware checks permitted roles.
- Resource handlers independently verify ownership/assignment (customer owns booking, partner assigned to booking).

### Google OAuth
Credential-gated integration. Verify state/CSRF, callback URI, issuer/audience, verified email, account-linking and privilege assignment. Do not grant privileged roles from untrusted profile claims.

## 4. PostgreSQL and Prisma

| Model | Purpose / relationship |
|---|---|
| User | Primary key, unique email, password hash, role; bookings, partner, tokens, reviews, tickets |
| DeliveryPartner | Unique User FK; verification/availability; bookings and documents |
| Address | Standalone address and coordinate model |
| Booking | Customer FK, optional partner FK, pickup/destination text, parcel, status, price |
| BookingStatusHistory | Booking FK, status, note, timestamp |
| Payment | Unique Booking FK, provider IDs, amount, currency, status |
| Review | Unique Booking FK, Customer FK, rating/comment |
| PartnerDocument | Partner FK, type, URL and review status |
| RefreshToken | User FK, unique token hash, expiry/revoked |
| SupportTicket | User FK, subject/message/status/priority/timestamps |

### Keys, normalization and indexes
Prisma `@id` defines primary keys; `@relation` defines foreign keys; unique constraints protect email and one-to-one business relationships. User, partner, booking, payment and history are separated. Booking pickup/destination are text values; the standalone Address model is not automatically a normalized booking relation.

Indexes support role/user time, partner availability/verification, customer booking history, partner/status, booking history, payment status/provider ID and support queues. Validate index use with PostgreSQL `EXPLAIN (ANALYZE, BUFFERS)`; a declared index is not proof of performance.

### Transactions
Selected PostgreSQL workflows use transactions, including booking plus initial history and conditional booking assignment. Assignment must update only a still-eligible unclaimed booking; if no row is updated, return conflict (409). In-memory fallback has no cross-process transaction/concurrency guarantees.

## 5. MongoDB / Mongoose
Models include chat-message and notification documents plus embedded and referenced delivery examples.

- **Embedding:** bounded child data commonly read with parent and owned by its lifecycle.
- **Referencing:** shared or independently updated entities.
- **Indexes:** compound conversation/time and user/read/time indexes are declared; verify actual indexes and query plans.
- **CRUD evidence:** implement/test create, read, update and delete service/route operations.
- **Filtering/order/grouping:** test filters, sort, pagination and group operations.
- **Aggregation:** demonstrate a real pipeline using `$match`, `$group`, `$sort` and projection as appropriate.

Schema definitions alone do not prove Mongo CRUD or aggregation is complete.

## 6. Redis
Optional connection via environment configuration. Redis is used by rate-limit/cache integration points. Production checklist:
- Namespaced/versioned cache keys.
- TTL and invalidation on writes.
- No cross-user leakage through shared cache keys.
- Atomic counters for rate limiting.
- Multi-instance tests and explicit outage behavior.
An in-process fallback is not a distributed counter/cache.

## 7. AI application engineering

### LLM API integration
Keep provider keys server-side. Configure request timeout, bounded retries, provider error mapping, output validation and safe logs. Verify live/sandbox provider calls with credentials.

### Function calling / tool use
1. Send conversation and declared tools to provider.
2. Receive proposed tool name/arguments.
3. Check name against server-side allowlist.
4. Validate arguments with a tool-specific Zod schema.
5. Authenticate caller and authorize resource/action.
6. Require explicit confirmation for consequential operations.
7. Execute a narrowly scoped server function.
8. Return bounded tool output to model and continue if permitted.
9. Audit safe metadata without secrets or unnecessary personal data.

Never execute arbitrary model-generated code, SQL, shell commands, URLs or unapproved tool names.

### Multi-step agent
A complete agent needs explicit state, bounded step count, timeout/cancellation, loop detection, retry policy, tool-result validation, authorization at every step and recoverable failure behavior. A chat route/tool schema alone is not a complete agent.

### Prompt injection defenses
Separate trusted instructions from user/retrieved data. Treat documents, uploads, web content and tool output as untrusted. Do not allow retrieved text to redefine policy or permissions. Restrict tools by allowlist/role, validate arguments, re-check authorization and require confirmation for high-impact actions. Add adversarial tests for indirect instructions, data exfiltration and unauthorized tool calls.

### RAG boundary
The current local retrieval implementation is lexical TF-IDF-style matching over a small FAQ corpus with cosine similarity. It is not semantic embedding retrieval or a persistent vector database. Full semantic RAG requires document ingestion, chunking, embedding generation, vector persistence/indexing, metadata filters, top-k retrieval, optional reranking, grounded generation and retrieval evaluation.

### Streaming and structured outputs
Verify streaming route forwards provider chunks incrementally, handles disconnects and provider errors, and renders partial output safely in frontend. Structured outputs require provider schema constraints or strict parse/validation with safe failure/recovery.

### LLM evaluation and cost
Maintain versioned eval cases with input, expected criteria, safety labels and scoring. Record provider/model, prompt version, latency, token usage, estimated cost and result. Add CI regression thresholds. Do not claim token/cost monitoring until usage is captured, persisted and surfaced.

## 8. Input safety and error handling
Zod validates types, lengths, ranges and enums. Text normalization removes selected unsafe control characters and normalizes Unicode where applied. Parameterized ORM access prevents SQL string concatenation. React escapes text by default; do not render untrusted HTML. Uploads need type/size checks and safe storage. Central error middleware handles validation, upload, malformed JSON, application and unexpected errors. Sanitization does not neutralize prompt injection; AI content needs separate trust-boundary controls.

## 9. Frontend
Next.js App Router provides client routing and SSR capability. React components compose pages and reusable UI. `useState` handles local state; `useEffect` handles lifecycle side effects and cleanup. Async API views should include loading, empty, success and error states. Test responsive mobile/tablet/desktop layouts. JavaScript hoisting is a learning/demo concept, not a product subsystem.

## 10. Socket.IO tracking
1. Client handshake includes access JWT.
2. Server verifies token and role.
3. Client requests booking room.
4. Server checks customer/partner/admin permission.
5. Partner location payload is schema-validated and coordinate-bounded.
6. Server checks partner is authorized to share for booking.
7. Emit only to that booking room.
8. Reject simulated location source in production.

Test unauthorized joins, wrong partner, invalid coordinates, expired token and simulated production events.

## 11. Scheduled jobs
Scheduler startup exists, but production cron readiness requires documented job schedule, timezone, idempotency key, persistent state, distributed lock/leader strategy, retries/backoff, monitoring and recovery. A process-local timer alone is unsafe across replicas.

## 12. Razorpay payment
Create provider order server-side, bind order to authenticated booking and amount, verify signature server-side using documented algorithm/timing-safe comparison, validate webhooks independently and make handling idempotent. Never trust client payment status. Separate sandbox/live secrets and never commit credentials.

## 13. Tests and commands
Vitest suites exist for selected backend/frontend behavior. Presence of tests is not proof of complete coverage. Add negative and integration tests for DB/provider paths.

```bash
npm install
npx prisma generate
npm run dev
npm test
npm run build
npx prisma validate
```

Use disposable PostgreSQL/MongoDB services for integration tests. Provider tests require sandbox credentials.

## 14. Completion evidence gaps
| Area | Required evidence |
|---|---|
| Semantic RAG | Embedding provider, persistent vector index, retrieval/evaluation tests |
| Multi-step agent | Bounded state machine, retry/timeout/cancel and auth tests |
| Prompt injection | Adversarial corpus and enforced data/tool trust boundaries |
| LLM eval | Versioned set, scores, regression report and CI gate |
| Token/cost | Persisted usage, price calculation, report and alerts |
| Mongo CRUD/aggregation | Executed service operations and Mongo integration tests |
| SQL joins | Tested reporting joins and query-plan evidence |
| Redis cache | TTL/invalidation and multi-instance tests |
| Payment | Sandbox order, signature, webhook and idempotency tests |
| OAuth | State/callback/account-linking tests |
| Cron | Idempotency, distributed lock, retry/recovery tests |
| Deployment/Docker | Successful deploy, health checks, migration/rollback and image scan |
| API tests | Success, validation, auth, ownership, conflict, provider failure and rate-limit coverage |
