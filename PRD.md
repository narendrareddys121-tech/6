# PICKUP — Product Requirements Document (PRD)

**Repository:** `narendrareddys121-tech/6`  
**Branch:** `main`  
**Review date:** 2027-01-01

> This PRD records product requirements and maps the supplied engineering rubric to current evidence. Partial/unverified items are not represented as delivered.

## 1. Product summary
PICKUP is a local pickup and delivery platform. Customers request parcel deliveries, review estimates, track bookings and access payment/support information. Delivery partners manage availability and delivery progress. Administrators manage users, partners, bookings, payments and support. An AI assistant supports delivery-related questions and selected workflows.

## 2. Problem
Customers need a clear way to request a local delivery and understand the estimated route/price. Partners need a controlled workflow to accept and fulfill requests. Administrators need operational visibility and support tools.

## 3. Users
- **Customer:** register/login, manage profile, estimate route/fare, create and track bookings, review payment/invoice and contact support.
- **Delivery partner:** register, submit documents, await approval, set availability, accept eligible jobs, update status and share location.
- **Administrator:** approve partners, oversee users/bookings/payments, triage support and review operational summaries.

## 4. Goals and non-goals

### Goals
1. Simple responsive booking experience.
2. Route/fare estimate before booking confirmation.
3. Secure identity, role and ownership enforcement.
4. Prevent double assignment in durable PostgreSQL workflow.
5. Booking-scoped real-time tracking.
6. Clearly distinguish live provider data from demo fallback.
7. Safe AI assistance with restricted tools.

### Non-goals for current MVP
- Claim nationwide service coverage or production SLA without evidence.
- Treat local fallback data as durable.
- Treat lexical FAQ matching as semantic RAG.
- Claim external providers are live without sandbox verification.
- Claim all checklist items are complete merely because documented.

## 5. Functional requirements

### Identity and access
- **FR-001:** Customers and partners can register and sign in.
- **FR-002:** Passwords are bcrypt-hashed before persistence.
- **FR-003:** Access JWTs are signed and verified by API middleware.
- **FR-004:** Refresh sessions support expiry and revocation.
- **FR-005:** Google OAuth is available only when configured and validates state/callback/identity.
- **FR-006:** Customer, partner and admin roles are enforced with resource ownership checks.
- **FR-007:** Sensitive endpoints are rate-limited.

### Booking and delivery
- **FR-008:** Customer enters pickup, destination, parcel type, weight and optional notes.
- **FR-009:** Customer can request route and fare estimate.
- **FR-010:** Local route fallback is visibly labelled demo and never represented as live route data.
- **FR-011:** Booking creation requires authenticated customer.
- **FR-012:** Booking and initial status history are persisted consistently in PostgreSQL mode.
- **FR-013:** Approved/available partner can accept an eligible booking.
- **FR-014:** PostgreSQL assignment is concurrency-safe; only one partner can claim a booking.
- **FR-015:** Status changes follow explicit transitions and are recorded in history.
- **FR-016:** Customers can view their own booking history and tracking.
- **FR-017:** Only authorized booking participants can join tracking room.
- **FR-018:** Location sharing requires browser permission; simulated locations are labelled and rejected in production.

### Payments, support and files
- **FR-019:** Backend creates provider payment order when configured.
- **FR-020:** Payment success requires server-side signature/webhook verification.
- **FR-021:** Webhook processing is idempotent.
- **FR-022:** Customers can create/view their own support tickets.
- **FR-023:** Admins can triage support tickets.
- **FR-024:** Uploads enforce type/size constraints and use configured storage; missing credentials produce explicit unavailable/error state.

### AI assistant
- **FR-025:** Assistant answers delivery questions using configured LLM provider or clearly labelled local/demo mode.
- **FR-026:** Server exposes only allowlisted, schema-validated tools.
- **FR-027:** Each tool execution re-checks identity, role and resource ownership.
- **FR-028:** Consequential actions require explicit user confirmation.
- **FR-029:** Retrieved documents and tool outputs are untrusted data, not instructions.
- **FR-030:** Multi-step agent has step limits, explicit state, timeouts and failure handling before being described as an agent.
- **FR-031:** Streaming is incremental and safely handles disconnects/errors.
- **FR-032:** Structured output is schema-validated; invalid output is rejected or safely recovered.
- **FR-033:** Versioned LLM evaluation cases run as regression tests.
- **FR-034:** Token usage and estimated provider cost are captured and inspectable.
- **FR-035:** Semantic RAG uses embeddings and persistent vector index if required; lexical retrieval is labelled demo.

## 6. Non-functional requirements
- **Security:** bcrypt, JWT validation, least privilege, ownership checks, rate limiting, validation, safe output, prompt-injection defenses and payment signature verification.
- **Reliability:** provider failures are explicit; no fake success.
- **Integrity:** relational constraints and transactions for critical workflows.
- **Performance:** indexed and paginated reads; measure with representative data.
- **Usability:** responsive accessible UI, loading/empty/error states and clear demo labels.
- **Privacy:** permission-based, booking-scoped location; avoid unnecessary personal data in logs.
- **Maintainability:** versioned API, migrations, tests and documented environment.
- **Operations:** health checks, logs/metrics, backups and rollback.

## 7. Acceptance criteria
1. Customer can register/login and access only own account/booking data.
2. Passwords are never stored in plaintext.
3. Invalid/expired JWTs are rejected; forbidden role action is denied.
4. Invalid input returns 4xx; missing resource 404; state conflict 409.
5. Route estimate distinguishes provider data from demo fallback.
6. Booking assignment is concurrency-safe in PostgreSQL mode.
7. Valid status transitions are recorded; invalid transitions rejected.
8. Tracking room joins and location updates are booking-authorized.
9. Payment is not successful until server verification passes.
10. AI tools are allowlisted, validated, authorized and confirmation-gated.
11. Retrieved content cannot override trusted instructions or tool permissions.
12. Async frontend views show loading and error states.
13. Automated tests cover normal and failure paths.
14. Docker Compose starts local services with configured environment.
15. Provider-backed capabilities pass sandbox tests before called integrated.

## 8. Engineering rubric traceability

| Area | Checklist concept | Current evidence / remaining work |
|---|---|---|
| AI App Eng | Function calling / tool use | Partial; verify provider call loop, allowlist, argument schema and execution tests |
| AI App Eng | LLM API integration | Partial/credential-gated; sandbox provider verification |
| AI App Eng | LLM eval sets | Partial/demo; version dataset, scoring and CI regression |
| AI App Eng | Multi-step agent | Partial/unverified; bounded orchestration, state, retry and recovery |
| AI App Eng | Prompt injection awareness & defenses | Partial; add adversarial tests and trusted/untrusted separation |
| AI App Eng | RAG — embeddings & vector retrieval | Partial; local TF-IDF is lexical, not semantic embedding/vector DB |
| AI App Eng | Streaming responses | Partial/unverified; verify incremental provider-to-browser flow |
| AI App Eng | Structured outputs | Partial/unverified; enforce provider schema and validate/recover output |
| AI App Eng | Token & cost monitoring | Gap; capture/persist usage, calculate cost and expose report |
| Auth & Security | Input sanitization & injection awareness | Partial; normalization/Zod plus output encoding and prompt tests needed |
| Auth & Security | JWT issuance & verification | Code path implemented; test expiry and invalid token |
| Auth & Security | OAuth / 3rd-party login | Partial; Google credential/state/callback/account-linking tests |
| Auth & Security | Password hashing | bcrypt code path |
| Auth & Security | Rate limiting | Redis-optional path; multi-instance tests required |
| Auth & Security | Role-based authorization checks | Role middleware and ownership checks |
| Backend & System Design | Backend deployment | Partial; deployment and production evidence required |
| Backend & System Design | HTTP status codes used correctly | Central error handling; endpoint contract tests required |
| Backend & System Design | Problem modeling | Booking, partner, payment and status-history domain models |
| Backend & System Design | RESTful endpoint design | Versioned /api/v1 route groups |
| Backend & System Design | Server-side error handling | Central validation/upload/JSON/unexpected error handling |
| Backend & System Design | Frontend/backend/DB/system integration | Partial; verify persistent DB and provider end-to-end |
| Engineering Practices | Automated API testing / integration tests | Partial; expand database/provider integration coverage |
| Engineering Practices | Docker containerization | Dockerfiles/Compose; run smoke test and image scan |
| Engineering Practices | Writing unit tests | Vitest suites; verify critical-path coverage |
| Frontend | Async data fetching from API | API service and async workflows |
| Frontend | Client-side routing | Next.js App Router |
| Frontend | JavaScript — Hoisting | Learning/demo concept, not product subsystem |
| Frontend | Loading & error UI states | Audit all asynchronous pages |
| Frontend | React component composition | React component architecture |
| Frontend | Responsive layout & styling competence | Responsive UI; viewport tests needed |
| Frontend | Side effects with useEffect | Used where needed; verify cleanup/dependencies |
| Frontend | State management with useState | Local component state |
| NoSQL (Mongo) | Aggregation pipelines | Gap/unverified; implement and test real aggregation |
| NoSQL (Mongo) | CRUD operations (Mongo) | Models exist; prove CRUD service/route operations |
| NoSQL (Mongo) | Embedding vs referencing relationships | Example schemas for both |
| NoSQL (Mongo) | Indexing for query performance (Mongo) | Schema indexes; verify actual indexes/query plans |
| NoSQL (Mongo) | Filtering, ordering, grouping | Partial/unverified; executed queries and tests needed |
| SQL (Postgres) | Indexing for query performance (SQL) | Prisma indexes; validate with EXPLAIN ANALYZE |
| SQL (Postgres) | Normalization basics | Relational schema; document address denormalization |
| SQL (Postgres) | ORM usage (Prisma/Sequelize) | Prisma schema/client/migrations |
| SQL (Postgres) | Relational schema design with PK/FK | Prisma PK, FK, relations and constraints |
| SQL (Postgres) | SQL JOINs | Prisma relation access; add tested report/join evidence if required |
| SQL (Postgres) | Transactions | Selected booking/assignment transactions |
| System & Integration | 3rd-party API integration | Partial: Google, Razorpay, Cloudinary and LLM provider need credentials |
| System & Integration | Caching with Redis | Partial; verify TTL and invalidation |
| System & Integration | Payment gateway integration | Partial; Razorpay sandbox/signature/webhook evidence required |
| System & Integration | Scheduled jobs / cron | Partial; prove job schedule, idempotency, lock and retries |
| System & Integration | Server-side rendering | Next.js App Router capability; verify auth/data boundaries |
| System & Integration | WebSocket / real-time communication | Socket.IO JWT-authenticated booking tracking path |

## 9. Prioritized roadmap

### P0 — core security and workflow
- Test role/ownership enforcement and token lifecycle.
- Verify OAuth state/callback and account linking.
- Test booking transaction and assignment concurrency against PostgreSQL.
- Add payment signature/webhook idempotency tests.
- Add prompt-injection adversarial tests and enforce tool authorization.

### P1 — AI and data rubric
- Complete provider function calling and bounded multi-step agent.
- Implement semantic embeddings and persistent vector retrieval if required.
- Verify streaming and structured outputs.
- Add versioned LLM eval set and CI regression gate.
- Persist token usage/cost.
- Add Mongo CRUD, filtering, sorting, grouping and aggregation tests.
- Add SQL reporting joins and index-plan evidence.
- Verify Redis TTL and invalidation.

### P2 — release readiness
- Verify cron idempotency, locks and retries.
- Run Docker smoke tests and image scan.
- Sandbox-test OAuth, Maps, Razorpay, Cloudinary and LLM.
- Configure TLS, secrets, logs/metrics, backups, migrations and rollback.

## 10. Release gates
Do not call the product production-ready until critical security tests pass, durable migrations and backup/restore are verified, provider sandbox flows pass, webhook idempotency is tested, AI tool/prompt-injection defenses pass, monitoring/TLS/secrets/rollback are configured and demo fallbacks are never presented as live results.
