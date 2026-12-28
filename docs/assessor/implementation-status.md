# Implementation Status

## Genuine implementations
- JWT access/refresh tokens, bcrypt password hashing and RBAC middleware.
- Zod server validation and centralized status/error handling.
- Prisma relational model, SQL migration, indexes and status history.
- Mongoose schemas and persistence paths for chat messages and notifications, with in-memory demo fallbacks.
- Booking creation, assignment conflict protection, status transitions and cancellation.
- Parcel upload validation and a credential-gated Cloudinary upload path.
- Razorpay order and signature verification paths; provider calls require credentials and were not live-tested.
- JWT-protected Socket.IO booking rooms; partners can explicitly share browser GPS after granting permission.
- AI structured output validation, bounded tool-call loop and booking confirmation bound to displayed details.
- Redis-backed fare cache and atomic rate limiting with process-local fallbacks.
- Docker Compose and Dockerfiles are present, but runtime startup has not been verified.
- Next.js role pages, booking, tracking, assistant, technical lab and responsive CSS.
- Shared responsive application chrome, accessible navigation, refreshed landing page, and redesigned customer/partner registration forms.
- Booking route and fare estimates, with Maps-backed routing when configured and an explicit fixed-distance demo label otherwise; route metadata is stored with bookings.
- Customer notification preferences, support ticket submission/history, admin support queue, and authenticated booking invoices with print/save-to-PDF.
- Partner availability/status actions and permission-based browser geolocation sharing for assigned deliveries.
- Browser-based loading/error states and a responsive blue/navy interface across the principal product routes.
- Plain-text input normalization (Unicode normalization, control-character removal, and post-normalization length checks) is applied to user-provided names, routes, messages, and support text. Prisma values remain parameterized; React renders untrusted values as text.
- MongoDB relationship patterns in `backend/src/models/mongo.ts` have concrete Mongoose models: embedded customer/parcel snapshots and separately referenced customer/parcel documents, with schema and compound-index tests.
- Technical Lab now runs explicit demos for function hoisting, promises versus callbacks, embedded versus referenced document shapes, input safety, responsive breakpoints, SSR, and the Git/CI flow.
- GitHub Actions CI is configured for pushes and pull requests to `main`; the remote workflow result remains dependent on GitHub runner execution.
- Executable browser demonstrations for closures, event-loop ordering, and function declaration hoisting.
- Local RAG retrieval uses sparse TF-IDF vectors with cosine ranking over the delivery knowledge base; the local answer is extractive, not LLM-generated.
- Unit/integration tests for auth, input normalization/injection boundaries, relationship schemas/indexes, validation, route protection, AI confirmation, rate limiting, local retrieval, route fallback, SSR markup, and Technical Lab interactions. Verified locally: 35 backend and 8 frontend tests pass; backend/frontend builds and Prisma validation pass.

## Credential-dependent integrations
Google OAuth, live Razorpay, Cloudinary, an LLM provider, Google Maps and live MongoDB/Redis
are activated by environment configuration and have not been verified against live services.

## Demonstrations and incomplete areas
- The assistant evaluation endpoints and SQL/Mongo lab routes remain static examples, not production query/evaluation systems. Local RAG retrieval is implemented, but semantic provider embeddings and generated answers are not.
- `infrastructure/cron/scheduledJobs.ts` is a job specification only; there is no scheduler executing it.
- Location-specific partner discovery/routing is not implemented. Browser GPS sharing is available after partner action and customer permission prompts, but location accuracy and provider-backed maps were not live-verified.
- Provider usage tokens are returned by live AI calls, but cost accounting/persistence is not implemented.
- Docker Compose could not be exercised because the Docker Desktop engine was unavailable.
