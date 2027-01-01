# PICKUP — High-Level Design (HLD)

**Document status:** As-built architecture with explicit gaps  
**Product:** PICKUP local pickup and delivery platform  
**Initial service area:** Bengaluru  
**Last reviewed:** 2027-01-01

> This document distinguishes implemented behavior, credential-gated integrations, demonstrations, and planned work. A checklist item is not considered implemented merely because a package, route name, or UI page exists.

## 1. Purpose and scope

PICKUP connects customers who need a local parcel collected and delivered, delivery partners who fulfil requests, and administrators who oversee partner approval and operations. The platform includes a customer/partner/admin web application, a versioned API, relational and document data models, optional cache infrastructure, payment and map provider adapters, and an AI-assistance area.

The repository is an MVP/learning project. It is not represented as a fully production-certified system. In particular, the local RAG implementation is lexical TF-IDF retrieval rather than a hosted dense-vector database; provider credentials are required for live external services; and some rubric topics are represented by labs/examples rather than complete production workflows.

## 2. Architecture at a glance

\`\`\`mermaid
flowchart LR
  C[Customer browser] --> WEB[Next.js 15 / React 19]
  P[Partner browser] --> WEB
  A[Admin browser] --> WEB
  WEB -->|REST /api/v1| API[Express 5 API]
  WEB <-->|Socket.IO| API
  API --> AUTH[JWT / bcrypt / Google OAuth]
  API --> PG[(PostgreSQL via Prisma)]
  API --> MG[(MongoDB via Mongoose)]
  API --> RC[(Redis)]
  API --> MAP[Google Routes API]
  API --> PAY[Razorpay]
  API --> FILE[Cloudinary]
  API --> LLM[LLM provider]
  API --> JOB[In-process scheduled jobs]
\`\`\`

### 2.1 Main components

| Component | Responsibility | Current status |
|---|---|---|
| Next.js frontend | Customer, partner and admin experiences; routing, forms, loading/error states and API calls | Implemented; verify individual pages/tests for feature depth |
| Express API | REST endpoints, validation, authentication, business rules, provider calls and centralized errors | Implemented |
| PostgreSQL + Prisma | Durable relational users, partners, bookings, status history, payments, reviews, documents, refresh tokens and support tickets | Schema and data access implemented; requires configured database and migrations |
| MongoDB + Mongoose | Chat-message/notification models and embedded-versus-referenced relationship examples | Models implemented; live persistence depends on MongoDB configuration |
| Redis | Shared rate-limit counters and cache key/TTL definitions | Redis-backed rate limiting implemented; cache coverage is limited, not a universal cache layer |
| Socket.IO | Authenticated booking tracking rooms and partner location events | Implemented; location is real only when sourced from browser geolocation |
| External providers | Google Routes, Google OAuth, Razorpay, Cloudinary and LLM provider | Credential-gated; not certified against live accounts |
| Scheduler | Expired refresh-token cleanup and old chat-message purge | In-process cron-like scheduler implemented; not a distributed job system |

## 3. Runtime and request flow

### 3.1 Estimate and create a booking

1. Customer enters pickup, destination, parcel type and weight in the web UI.
2. Frontend calls \`POST /api/v1/maps/route\` and \`POST /api/v1/fare/calculate\`.
3. With \`GOOGLE_MAPS_API_KEY\`, the backend requests driving distance/duration from Google Routes. Without it, the API returns a fixed 12 km \`LOCAL_DEMO\` estimate; the UI must label it as sample data.
4. An authenticated customer submits \`POST /api/v1/bookings\`.
5. Backend validates the request, recalculates route/fare server-side, creates a \`PENDING\` booking and initial status-history entry.
6. PostgreSQL is the durable path. Selected flows have process-memory fallback when PostgreSQL is unavailable; that fallback is volatile and unsuitable for production.

### 3.2 Partner assignment and delivery

1. An approved partner marks availability and views eligible open requests.
2. Partner acceptance uses a conditional transactional claim in PostgreSQL so two partners cannot claim the same unassigned booking.
3. Status changes follow an allowlisted transition graph and create history records.
4. Tracking clients authenticate their Socket.IO handshake with an access JWT.
5. A client may join a booking room only after the backend checks booking access. Partner location events are schema-validated and checked against assignment/role. Production rejects simulated location sources.

### 3.3 Payment

The backend creates Razorpay orders only when configured. The server verifies payment signatures and webhook signatures; the browser is not authoritative. Missing credentials must produce an explicit unconfigured/demo state and must never be described as a successful live payment.

### 3.4 AI assistance

The application exposes AI chat/streaming, tool-use and local retrieval routes. Tool definitions are allowlisted and arguments are validated; consequential booking creation/cancellation requires explicit user confirmation. Local retrieval currently uses a small in-repository knowledge base with TF-IDF term vectors and cosine similarity, returning extractive passages. This is not a hosted embedding model or external vector database, and the result is not a fully generative grounded RAG answer. Provider-backed LLM calls require configuration.

## 4. Data architecture

### 4.1 PostgreSQL relational model

The Prisma schema defines:

- \`User\` and role enum (\`CUSTOMER\`, \`PARTNER\`, \`ADMIN\`).
- \`DeliveryPartner\` one-to-one with a user.
- \`Booking\` related to customer and optional partner.
- \`BookingStatusHistory\`, \`Payment\`, \`Review\`, \`PartnerDocument\`, \`RefreshToken\` and \`SupportTicket\`.
- \`Address\` as a standalone model; current booking routes store pickup/destination text directly rather than linking Address records.

Primary keys are generated string IDs; foreign keys enforce relations. Unique constraints include user email, partner user ID, one payment/review per booking, and refresh-token hash. Query indexes cover role/creation time, customer history, partner/status, booking status/creation, history chronology, payment status/order and support queue/user chronology.

### 4.2 MongoDB document model

Mongoose models include persisted chat messages and notifications with user/conversation/time indexes. Additional example schemas demonstrate embedding a customer snapshot and parcel subdocuments versus referencing customer/parcel documents by ObjectId. These examples are useful for modeling and tests; do not infer that all live booking flows are persisted in MongoDB.

### 4.3 Redis

Redis configuration defines fare quote, partner availability, booking-lock and rate-limit key prefixes and TTL values. The active Redis store uses an atomic increment/expiry script for shared API rate limiting (100 requests per 60-second window). If Redis is absent/unavailable, middleware falls back to process-local express-rate-limit behavior. A process-local fallback is not shared across instances.

## 5. Security architecture

- Passwords are bcrypt-hashed; raw passwords are not stored.
- Access JWTs are verified by API middleware. Refresh-token hashes, expiry and revocation state are stored in PostgreSQL.
- Google OAuth is supported as a credential-gated third-party login flow.
- Role authorization and resource ownership checks protect customer, partner and admin operations.
- Zod schemas validate request data. Plain-text normalization removes unsafe control characters, applies Unicode NFC normalization, trims and enforces lengths. This is not a universal HTML/SQL/XSS sanitizer.
- Prisma parameterization and context-safe React rendering remain required. Never render untrusted HTML directly.
- Helmet, configured CORS, JSON body limit, upload size/type checks, rate limiting and centralized error handling provide additional safeguards.
- Razorpay signatures are verified server-side with timing-safe comparison.
- AI tools are allowlisted, tool arguments validated, and sensitive actions require confirmation. Prompt-injection awareness is not equivalent to a complete isolation boundary: retrieved/user text must remain untrusted data, never override system policy, and tools must independently enforce authorization.

## 6. API and integration design

The API is rooted at \`/api/v1\` and uses JSON for normal request/response workflows, multipart for uploads, and server-sent events for AI streaming where configured. HTTP responses use conventional 2xx, 400, 401, 403, 404, 409, 413, 429, 5xx classes according to success, validation, authentication, authorization, conflict, upload, rate-limit and server/provider failure.

Key groups: authentication; bookings and status history; maps/fare; partner onboarding/availability; users/preferences; payments; support/notifications; AI chat/stream/RAG/evaluation; admin; health and integration diagnostics. Exact route contracts are maintained in \`docs/api/endpoints.md\` and \`backend/src/routes/api.ts\`.

External integration boundaries:
- Google Routes: route distance/duration; requires API key.
- Google OAuth: third-party sign-in; requires client credentials and callback configuration.
- Razorpay: order creation, verification and webhook; requires keys/secrets.
- Cloudinary: media storage; requires account credentials.
- LLM provider: chat/stream/tool calls; requires provider configuration.
- PostgreSQL, MongoDB and Redis: require reachable service URLs for durable/shared behavior.

## 7. Deployment and operations

The repository contains Dockerfiles for the backend and frontend plus Docker Compose services for PostgreSQL, MongoDB, Redis, backend and frontend. Local ports are web 3000 and API 4000. Runtime deployment requires secure environment variables, database migrations, provider configuration, correct public API/socket URLs, HTTPS, health checks and operational monitoring. Docker files establish containerization support; they do not prove a successful production deployment.

Scheduled cleanup currently runs inside the API process: expired refresh-token cleanup every five minutes and chat-message retention cleanup daily. Multiple API replicas could run the same in-process schedule; use a dedicated scheduler/worker and distributed locking before scaling replicas.

## 8. Rubric coverage and implementation truth

Status meanings: **Implemented** = concrete code path exists; **Partial/demo** = limited scope, local algorithm, example or credential-gated behavior; **Planned/not verified** = not established by the inspected implementation. This matrix is a codebase assessment, not a claim that every workflow has been tested in production.

| Checklist concept | Status | Evidence / boundary |
|---|---|---|
| Function calling / tool use | Partial | Allowlisted AI tools and validated arguments exist; verify provider-backed execution/configuration |
| LLM API integration | Partial | Provider-gated AI routes; live credentials/runtime not verified |
| LLM eval sets | Partial | Evaluation route/lab exists; not a mature versioned eval dataset/CI quality gate |
| Multi-step agent | Partial | Tool-use orchestration exists; durable planner/agent loop and robust step recovery not established |
| Prompt injection awareness & defenses | Partial | Tool allowlist, argument validation and confirmation; retrieved text remains untrusted; no claim of complete prompt-injection immunity |
| RAG — embeddings & vector retrieval | Partial | Local TF-IDF vectors + cosine retrieval; not dense neural embeddings or a managed vector DB |
| Streaming responses | Implemented/credential-gated | AI streaming endpoint uses SSE; live provider stream depends on configuration |
| Structured outputs | Partial | Request/tool schemas validate structured arguments; provider-enforced JSON-schema output not confirmed |
| Token & cost monitoring | Planned/partial | No verified persistent token/cost ledger or budget alerting |
| Input sanitization & injection awareness | Partial | Unicode/control-character normalization and Zod length validation; context-specific output encoding/parameterization still required |
| JWT issuance & verification | Implemented | Signed access tokens and verification middleware |
| OAuth / 3rd-party login | Partial | Google OAuth routes exist; live credentials/callback not verified |
| Password hashing | Implemented | bcrypt hashing |
| Rate limiting | Implemented | Redis atomic counter with local fallback |
| Role-based authorization checks | Implemented | CUSTOMER/PARTNER/ADMIN authorization and ownership checks |
| Backend deployment | Partial | Dockerfile/Compose present; no verified production deployment |
| HTTP status codes used correctly | Implemented | Centralized typed errors and route status handling |
| Problem modeling | Implemented | Booking, partner, payment, support and status-history models |
| RESTful endpoint design | Implemented | Versioned \`/api/v1\` route groups |
| Server-side error handling | Implemented | Zod, Multer, app, JSON parse and generic error handlers |
| Frontend/backend/DB/system integration | Partial | Integrations wired; live external dependencies require configuration |
| Automated API/integration tests | Partial | Vitest/Supertest tests exist; live provider integration tests not certified |
| Docker containerization | Implemented | Frontend/backend Dockerfiles and Compose stack |
| Unit tests | Implemented | Backend and frontend Vitest suites |
| Async API data fetching | Implemented | Frontend API service and async request flows |
| Client-side routing | Implemented | Next.js App Router |
| JavaScript hoisting | Demo/lab | Teaching demonstration, not a core booking feature |
| Loading & error UI states | Implemented | UI states exist; page-level coverage should be tested |
| React component composition | Implemented | React/Next component architecture |
| Responsive layout/styling | Implemented | Responsive UI implementation; visual QA remains necessary |
| useEffect side effects | Implemented | React effects used in client-side flows |
| useState state management | Implemented | React state in interactive components |
| Mongo aggregation pipelines | Planned/not verified | No verified production aggregation pipeline in inspected model/routes |
| Mongo CRUD | Partial | Mongoose models exist; complete production CRUD coverage not established |
| Mongo embedding vs referencing | Implemented as examples | Both schema patterns and tests exist |
| Mongo query indexes | Implemented | Mongoose indexes defined; live explain-plan performance not measured |
| SQL query indexes | Implemented | Prisma schema indexes; live query-plan benchmarks not measured |
| SQL normalization basics | Implemented in schema design | Separate relational entities and FK relations; Address not currently used by booking route |
| Prisma/Sequelize ORM | Implemented | Prisma client/schema/migrations |
| Relational PK/FK schema | Implemented | Prisma IDs, relations and constraints |
| SQL JOINs | Implemented through ORM relations | Prisma relation queries; direct raw SQL join examples not confirmed |
| SQL transactions | Implemented | Transactional booking/status/payment paths |
| Third-party API integration | Partial | Google Routes, OAuth, Razorpay, Cloudinary and LLM adapters; credentials needed |
| Redis caching | Partial | Redis rate-limit store and cache key/TTL config; broad application cache coverage not established |
| Payment gateway | Partial | Razorpay order/signature/webhook paths; live account verification not performed |
| Scheduled jobs / cron | Implemented, single-process | In-process cron matcher and cleanup jobs; not distributed/HA |
| Server-side rendering | Implemented | Next.js App Router SSR capability |
| WebSocket / real-time communication | Implemented | Authenticated Socket.IO tracking rooms and events |

## 9. Known constraints and next steps

1. Add a real dense embedding provider and persistent vector store; retain source metadata and retrieval tests.
2. Build a versioned LLM evaluation dataset with deterministic scoring and CI thresholds.
3. Record model, prompt/version, input/output tokens, estimated cost and request ID; add budgets and alerts.
4. Harden agent execution with bounded steps, timeouts, tool-level authorization, idempotency, audit logs and prompt-injection tests.
5. Implement and test Mongo aggregation/CRUD routes where the product requires them.
6. Expand Redis caching to actual fare/availability reads with invalidation and stampede controls.
7. Move scheduled tasks to a dedicated worker or managed scheduler before horizontally scaling the API.
8. Add live sandbox/contract tests for OAuth, payment, maps, uploads and LLM providers.
9. Run migrations, build, unit/integration tests, container scans, and deployment smoke tests in the target environment.

## 10. Local development

\`\`\`powershell
copy .env.example .env
npm install
npx prisma generate
npm run dev
\`\`\`

Web: \`http://localhost:3000\`  
API: \`http://localhost:4000/api/v1\`

Verification commands: \`npm run build\`, \`npm test\`, \`npx prisma validate\`. Configure services and credentials before interpreting provider-dependent features as live.
