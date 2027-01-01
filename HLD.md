# PICKUP — High-Level Design (HLD)

**Repository:** `narendrareddys121-tech/6`  
**Branch:** `main`  
**Review date:** 2027-01-01

> **Accuracy rule:** This document distinguishes implemented code paths from partial, demo, optional and unverified capabilities. Listing a feature is not proof that it is production-ready. Provider integrations require credentials and sandbox/live verification.

## 1. Purpose

PICKUP is a local pickup and delivery platform for customers, delivery partners and administrators. Customers create and track bookings; partners accept and fulfill them; administrators oversee users, partners, bookings, payments and support. The product also contains an AI-assistant/retrieval surface.

## 2. System context

```mermaid
flowchart LR
 C[Customer browser] --> F[Next.js React frontend]
 P[Partner browser] --> F
 A[Admin browser] --> F
 F -->|HTTP REST /api/v1| B[Express API]
 F <-->|Socket.IO| B
 B --> PG[(PostgreSQL + Prisma)]
 B --> MG[(MongoDB + Mongoose)]
 B --> R[(Redis - optional)]
 B --> L[LLM provider - optional]
 B --> G[Google OAuth / Routes - optional]
 B --> PAY[Razorpay - optional]
 B --> CL[Cloudinary - optional]
```

| Layer | Technology | Responsibility |
|---|---|---|
| Frontend | Next.js, React, TypeScript | Customer/partner/admin screens, routing, SSR, responsive UI |
| Backend | Node.js, Express, TypeScript | REST API, validation, authorization, business workflows |
| Relational database | PostgreSQL, Prisma | Users, partners, bookings, status history, payments, reviews, tokens, support |
| Document database | MongoDB, Mongoose | Chat/notification documents and relationship examples |
| Cache | Redis, ioredis | Optional caching and shared rate-limit counters |
| Realtime | Socket.IO | Authenticated booking-scoped tracking |
| AI | LLM provider integration and local retrieval | Assistant, retrieval and optional model workflows |
| External services | Google, Razorpay, Cloudinary | OAuth, routes, payment and file storage |
| Infrastructure | Docker / Compose | Local multi-service environment |

## 3. Core workflows

### 3.1 Booking
1. Customer enters pickup, destination and parcel details.
2. Frontend requests route and fare estimates.
3. Google Routes is used only when configured. A local fixed-distance fallback is demo data and must be labelled as such.
4. Authenticated customer submits a booking.
5. API validates input, calculates fare and persists booking plus initial status history.
6. Partner claims an eligible booking through a conditional database update/transaction to avoid double assignment.

### 3.2 Delivery and tracking
Partners set availability, accept eligible bookings and advance permitted status transitions. Status history is recorded. Socket.IO validates JWT identity and authorizes access to each booking room. Partner location payloads are validated and scoped to the booking.

### 3.3 Payments
The backend can create Razorpay orders when configured. Payment success must be based on server-side signature/webhook verification, not a browser callback alone. Webhook processing should be idempotent. Missing credentials must not result in simulated success.

### 3.4 AI assistant and retrieval
The repository has an AI integration surface and local TF-IDF-style lexical retrieval. Lexical retrieval is not semantic embedding retrieval and is not a persistent vector database. Provider-backed LLM calls, streaming, tool calling and evaluation are credential- and implementation-dependent.

## 4. Data architecture

### PostgreSQL
Prisma models cover User, DeliveryPartner, Address, Booking, BookingStatusHistory, Payment, Review, PartnerDocument, RefreshToken and SupportTicket. Primary keys, foreign keys and unique constraints express relationships. Indexes support user/role, partner availability, booking history/status, payment and support lookups. Booking pickup/destination are currently text fields; do not claim they are normalized references to Address unless that relation is implemented.

### MongoDB
Mongoose models include chat-message and notification documents and examples of embedded versus referenced delivery relationships. Schema indexes are declared for common lookups. Model declarations alone do not prove full CRUD, aggregation or production query usage.

### Redis
Redis is optional and used by cache/rate-limit integration points. Local in-process fallbacks are not shared across replicas and must not be represented as distributed production behavior.

## 5. Security architecture
- Hash passwords with bcrypt; never store plaintext passwords.
- Sign and verify access JWTs; enforce expiry and reject invalid tokens.
- Store refresh-token hashes with expiry/revocation state.
- Enforce CUSTOMER, PARTNER and ADMIN roles plus resource ownership checks.
- Validate request payloads with Zod; enforce upload limits, CORS, Helmet and rate limits.
- Use parameterized database access and context-appropriate output encoding.
- Verify payment signatures and webhooks server-side.
- Treat prompts, retrieved passages, uploaded text and tool outputs as untrusted.
- AI tools must be allowlisted, schema-validated and re-authorized at execution time. Require confirmation for consequential actions.

## 6. AI safety and agent boundaries
A safe function-calling path receives a model-proposed tool call, checks an allowlist, validates arguments, checks user permissions, requests confirmation for high-impact actions, executes a narrowly scoped function and returns a bounded result. Never execute arbitrary model-generated code, SQL, shell commands or URLs.

Prompt-injection defenses require separation of trusted instructions from untrusted data, restrictions on tool permissions, re-checking authorization, safe handling of retrieved content and adversarial tests. A chat endpoint or tool schema alone does not establish a complete multi-step agent.

## 7. Deployment and operations
Dockerfiles and Compose provide a local containerized stack. Deployment additionally requires configured secrets, managed databases, migrations, HTTPS, health checks, persistent storage, logs/metrics, backups and rollback procedures. A Docker setup is not evidence of a successful production deployment.

## 8. Complete rubric coverage and status

Status definitions: **Implemented/code path** means relevant code exists but still needs appropriate tests; **Partial/demo** means limited, optional, fallback or credential-gated; **Gap/unverified** means do not claim complete until evidence exists.

| Area | Concept | Assessment and remaining evidence |
|---|---|---|
| AI App Eng | Function calling / tool use | Partial: verify full provider tool-call loop, allowlist, schema and execution tests |
| AI App Eng | LLM API integration | Partial/credential-gated; verify provider adapter, timeout, retry and sandbox call |
| AI App Eng | LLM eval sets | Partial/demo; add versioned test cases, scoring and CI regression gate |
| AI App Eng | Multi-step agent | Unverified/partial; add bounded orchestration, state, retry, timeout and recovery |
| AI App Eng | Prompt injection awareness & defenses | Partial; add adversarial tests for user, retrieved and tool content |
| AI App Eng | RAG — embeddings & vector retrieval | Partial; local lexical TF-IDF retrieval is not embeddings/vector DB |
| AI App Eng | Streaming responses | Partial/unverified; test provider-to-browser incremental stream and disconnects |
| AI App Eng | Structured outputs | Partial/unverified; enforce provider schema and validate/recover malformed output |
| AI App Eng | Token & cost monitoring | Gap; capture usage, calculate costs, persist and report |
| Auth & Security | Input sanitization & injection awareness | Partial; Zod/normalization do not replace output encoding or prompt-injection defenses |
| Auth & Security | JWT issuance & verification | Implemented code path; test expiry, invalid tokens and key management |
| Auth & Security | OAuth / 3rd-party login | Partial; Google credentials, state, callback and account-linking tests required |
| Auth & Security | Password hashing | bcrypt code path; test registration and login |
| Auth & Security | Rate limiting | Redis-optional path; test shared counters across instances |
| Auth & Security | Role-based authorization checks | Role middleware and ownership checks; expand negative tests |
| Backend & System Design | Backend deployment | Partial; deployment target and production evidence required |
| Backend & System Design | HTTP status codes used correctly | Central error handling exists; add endpoint contract tests |
| Backend & System Design | Problem modeling | Booking, partner, payment and status-history domain models |
| Backend & System Design | RESTful endpoint design | Versioned /api/v1 route groups |
| Backend & System Design | Server-side error handling | Central validation, upload, JSON and unexpected-error handling |
| Backend & System Design | Frontend/backend/DB/system integration | Partial; verify every provider and persistent DB path end-to-end |
| Engineering Practices | Automated API testing / integration tests | Partial; expand DB and provider integration coverage |
| Engineering Practices | Docker containerization | Dockerfiles/Compose; run smoke tests and image scan |
| Engineering Practices | Writing unit tests | Vitest suites exist; verify critical-path coverage |
| Frontend | Async data fetching from API | API service and async workflows; test cancellation/retry |
| Frontend | Client-side routing | Next.js App Router |
| Frontend | JavaScript — Hoisting | Learning/demo concept, not a core service |
| Frontend | Loading & error UI states | Audit all asynchronous screens for loading/empty/error states |
| Frontend | React component composition | React component architecture |
| Frontend | Responsive layout & styling competence | Responsive UI; add viewport visual checks |
| Frontend | Side effects with useEffect | Used where required; verify cleanup/dependencies |
| Frontend | State management with useState | Local component state; no claim of global state solution |
| NoSQL (Mongo) | Aggregation pipelines | Gap/unverified; implement and test $match/$group/$sort pipeline |
| NoSQL (Mongo) | CRUD operations (Mongo) | Models exist; prove full CRUD service/route behavior |
| NoSQL (Mongo) | Embedding vs referencing relationships | Example schemas demonstrate both |
| NoSQL (Mongo) | Indexing for query performance (Mongo) | Schema indexes; verify actual indexes and explain plans |
| NoSQL (Mongo) | Filtering, ordering, grouping | Partial/unverified; add executed queries and tests |
| SQL (Postgres) | Indexing for query performance (SQL) | Prisma indexes; validate with EXPLAIN ANALYZE |
| SQL (Postgres) | Normalization basics | Relational models; document intentional address denormalization |
| SQL (Postgres) | ORM usage (Prisma/Sequelize) | Prisma schema/client/migrations |
| SQL (Postgres) | Relational schema design with PK/FK | Prisma primary keys, relations and constraints |
| SQL (Postgres) | SQL JOINs | Prisma relation access; add tested explicit join/report evidence if required |
| SQL (Postgres) | Transactions | Selected booking/assignment workflows use PostgreSQL transactions |
| System & Integration | 3rd-party API integration | Partial/credential-gated: Google, Razorpay, Cloudinary and AI provider |
| System & Integration | Caching with Redis | Partial; verify TTL, invalidation and cache behavior |
| System & Integration | Payment gateway integration | Partial/credential-gated; verify Razorpay sandbox, signatures and webhooks |
| System & Integration | Scheduled jobs / cron | Partial; prove job definitions, idempotency, locking and retries |
| System & Integration | Server-side rendering | Next.js App Router capability; verify route data/auth boundaries |
| System & Integration | WebSocket / real-time communication | Socket.IO JWT-authenticated, booking-scoped tracking path |

## 9. Priority risks and next steps
1. Complete provider-backed tool calls, streaming, structured outputs and bounded agent orchestration.
2. Add semantic embeddings, persistent vector storage, metadata filters and retrieval evaluation if semantic RAG is required.
3. Create a versioned LLM evaluation set and persist token/cost telemetry.
4. Add adversarial prompt-injection tests.
5. Implement and test Mongo aggregation/CRUD and SQL reporting joins if rubric-required.
6. Verify third-party integrations against sandbox accounts.
7. Harden deployment with TLS, secret management, monitoring, backups and rollback.

## 10. Evidence required to mark a feature complete
Require source implementation, documented configuration, unit and failure-path tests, integration tests against the real dependency or faithful test double, authorization tests, reproducible CI commands and provider sandbox evidence where applicable.
