# PICKUP Assessor Coverage Matrix

The prompt lists 57 numbered concepts (1–19 mandatory and 20–57 optional).
Status distinguishes working code from examples and external integrations that
cannot be verified without credentials/services. A route or example string is
not counted as a production implementation.

| # | Concept | Status | Evidence |
|---|---|---|---|
|1|LLM API integration|Credential-gated; live unverified|OpenAI-compatible endpoint in backend/src/services/aiProvider.ts; requires AI_API_*|
|2|Structured outputs|Implemented with provider configured|Live response is Zod-validated; providerless mode is a deterministic demo|
|3|HTTP status codes|Implemented|AppError, centralized middleware, integration tests|
|4|Problem modeling|Implemented|Prisma entities and docs/database/schema.md|
|5|RESTful endpoints|Implemented|backend/src/routes/api.ts|
|6|Server-side error handling|Implemented|Zod/AppError centralized middleware|
|7|System design|Implemented as a documented architecture|HLD/LLD cover frontend, API, PostgreSQL, MongoDB, Redis, AI and provider boundaries; live deployment is separately unverified|
|8|Async API fetching|Implemented|Next.js client pages|
|9|Client-side routing|Implemented|Next.js App Router pages|
|10|Closures|Implemented as an executable local demo|Technical Lab runs and displays a closure-backed counter|
|11|Event loop|Implemented as an executable local demo|Technical Lab schedules and displays synchronous, promise-microtask, and timer output|
|12|Hoisting|Implemented as an executable local demo|`frontend/app/technical-lab/page.tsx` calls a function declaration before its declaration; `frontend/tests/technical-lab.test.tsx` verifies the result|
|13|Component composition|Implemented|shared page/card/button patterns|
|14|useEffect|Implemented|technical lab, tracking, admin|
|15|useState|Implemented|booking, assistant, tracking, partner|
|16|Mongo CRUD|Working with demo fallback|/mongo/chat-messages performs Mongo CRUD when connected; otherwise uses in-memory Maps|
|17|Mongo schema modeling|Implemented|Mongoose schemas cover chat messages, notifications, embedded/reference delivery records, customers, and parcels|
|18|SQL PK/FK|Implemented|prisma/schema.prisma and migration|
|19|SQL JOINs|Implemented when PostgreSQL is connected|`/system/sql-lab` executes INNER and LEFT JOIN queries; the unavailable-database response is explicitly marked as an in-memory demo|
|20|Function/tool use|Implemented locally; live LLM credential-gated|Allowlisted tool loop in /ai/chat; create/cancel/status are authenticated and confirmation-gated|
|21|LLM evaluation set|Executable local policy evaluation|`/ai/evaluations/full` runs retrieval, injection, and tool-schema cases; live model quality still requires provider-backed evaluation|
|22|Multi-step agent|Implemented as a bounded tool-call loop|Up to four provider turns; tool calls are validated and mutating actions require matching user confirmation; no persistent agent memory|
|23|Prompt injection defenses|Layered defenses implemented|Input pattern checks, tool allowlisting, strict tool schemas, output validation and confirmation checks; not represented as a complete security guarantee|
|24|Local RAG retrieval|Implemented as an executable local demo|/ai/rag ranks the local delivery knowledge base using sparse TF-IDF vectors and cosine similarity; answer generation is extractive, not a live LLM|
|25|Streaming|Credential-gated; live unverified|GET /ai/stream implements SSE when a provider key is configured; otherwise emits demo chunks|
|26|Token/cost monitoring|Process-level tracking implemented|Live provider usage is aggregated by day/model; cost is estimated from configured per-million-token rates and explicitly unavailable when rates are unset; in-memory totals reset on restart|
|27|Input sanitization|Implemented for plain text|Unicode normalization, control-character removal and post-normalization length constraints in backend/src/utils/inputSanitization.ts; Prisma parameterization and React text escaping are the output-context protections|
|28|JWT|Implemented|access/refresh issuance, verification, logout and refresh|
|29|Google OAuth|Credential-gated; live unverified|/auth/google exchange flow requires configured Google credentials|
|30|Password hashing|Implemented|bcrypt registration/login|
|31|Rate limiting|Implemented with fallback|Redis atomic fixed-window counter when connected; process-local limiter when Redis is unavailable|
|32|RBAC|Implemented|authenticate/authorize middleware and role checks|
|33|Backend deployment|Configured; runtime unverified|Dockerfile/Compose exist; Docker engine was unavailable for a Compose run|
|34|File uploads|Credential-gated; live unverified|Multer limits/validation and Cloudinary upload path; provider not tested|
|35|Request validation|Implemented|Zod route/query/params and centralized errors|
|36|API integration tests|Implemented|Vitest/Supertest auth, booking, AI and RAG tests|
|37|Docker|Configured; runtime unverified|Dockerfiles and docker-compose; container startup/build not verified|
|38|Unit tests|Implemented|fare, transition and AI tool tests|
|39|Controlled forms|Implemented|booking and assistant controlled inputs|
|40|Form validation|Implemented|HTML constraints and Zod|
|41|Frontend deployment|Docker-ready|Next standalone build and production API environment|
|42|Loading/error UI|Implemented|Existing page states plus explicit sign-in, registration, and partner-application pending/error states|
|43|Responsive layout|Implemented|Responsive navigation and CSS grid breakpoints (3/2/1 columns); Technical Lab demonstrates and reports current viewport behavior|
|44|Mongo aggregation|Implemented when MongoDB is connected|`/system/mongo-lab` executes a role-count aggregation; disconnected mode computes an explicitly labeled in-memory result|
|45|Embedding vs referencing|Implemented with Mongoose schemas and an executable example|`backend/src/models/mongo.ts`: EmbeddedDeliveryExample stores customer/parcel subdocuments; ReferencedDeliveryExample uses ObjectId refs; schema/index tests and Technical Lab evidence|
|46|Mongo indexing|Implemented when MongoDB is connected|`/system/mongo-lab` reports schema indexes and runs `explain("executionStats")` on the indexed chat query|
|47|SQL filtering/grouping|Implemented when PostgreSQL is connected|`/system/sql-lab` executes parameterized filtering, ordering, and grouping queries; disconnected mode is explicitly labeled|
|48|SQL indexing|Implemented when PostgreSQL is connected|`/system/sql-lab` executes `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` against the status/createdAt index query|
|49|Normalization|Implemented|3NF Prisma entities and documentation|
|50|Prisma ORM|Implemented|schema, relations, migrations and generated client|
|51|Transactions|Implemented in selected workflows|Prisma transactions protect booking creation, assignment/state, and payment operations; database runtime unverified|
|52|Third-party APIs|Credential-gated; live unverified|Google Routes API is used for route estimates when configured; otherwise routes are explicitly labeled LOCAL_DEMO. OAuth, Razorpay, Cloudinary and AI also require provider credentials|
|53|Redis caching|Implemented with explicit fallback|Fare estimates and partner availability use TTL-backed Redis caches; rate-limit counters use atomic Redis operations; process/in-memory fallbacks are labeled|
|54|Razorpay payments|Credential-gated; live unverified|Order, signature verification and webhook paths; no live provider credentials/test performed|
|55|Cron jobs|Implemented|A minute-resolution scheduler executes expired-token cleanup every five minutes and old-chat cleanup daily; jobs skip cleanly when their database is unavailable|
|56|SSR|Implemented|/status is an async server component with no-store API requests and a per-request server-render timestamp|
|57|WebSockets|Implemented|JWT-authenticated booking rooms stream tracking updates; location sharing is permission-gated and simulated sources are rejected in production|

## Additional working product flows
The booking form requests a route estimate and fare, labels the no-key route as a
sample, and shows tracking, payment, and invoice links after creating a booking.
Customer notification preferences and support tickets have API-backed screens;
invoice details are loaded from the authenticated booking API. Partner location
sharing requires browser permission. These flows still depend on the configured
database/provider state described below.

## Honest external-service boundary
This repository cannot truthfully verify provider APIs without credentials and
reachable services. At this checkpoint, Docker Desktop's engine was unavailable;
PostgreSQL and Redis could not be verified as working, and Google Maps/payment/
OAuth/AI provider credentials were not available for live verification. The
current backend and frontend builds and tests are verified locally; that does not
certify external integrations or production readiness. The detailed prompt names
57 concepts (19 mandatory and 38 optional), despite also mentioning 63 concepts
and 25 mandatory items. Six additional mandatory concept names were not supplied,
so they cannot be mapped or claimed as implemented.

## Additional concepts in the assessor screenshot
| Concept | Evidence |
|---|---|
|JavaScript promises vs callbacks|Interactive comparison in the Technical Lab; frontend behavior test|
|Git workflow|`.github/workflows/ci.yml` runs Prisma generation, build, and tests on push/PR; `docs/engineering/GIT-WORKFLOW.md` documents branching, review, and merge|
|Hoisting|`frontend/app/technical-lab/page.tsx` calls a function declaration before its source position; verified in `frontend/tests/technical-lab.test.tsx`|
|Input sanitization and injection awareness|`backend/src/utils/inputSanitization.ts` normalizes plain text; Zod rejects NoSQL operator objects in text fields; Prisma parameterizes database values; React escapes rendered text; tested in `backend/src/tests/inputSanitization.test.ts` and `backend/src/tests/api.test.ts`|
|Responsive layout and styling|`frontend/app/globals.css` changes grid columns at 980px and 720px; the viewport demo and `frontend/tests/technical-lab.test.tsx` verify adaptive layout behavior|
|Server-side rendering|`frontend/app/status/page.tsx` is a forced-dynamic server component with no-store API fetches and a request-time timestamp; production build lists `/status` as dynamic|
|Embedding vs referencing|`backend/src/models/mongo.ts` Mongoose embedded/reference schemas, validation/index tests, and API/Technical Lab examples|
