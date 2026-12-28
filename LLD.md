# PICKUP Low-Level Design

**Status:** Current implementation

**Last updated:** 2026-12-28

## 1. Code organization

| Path | Contents |
|---|---|
| `frontend/app/` | Next.js routes and page-level UI |
| `frontend/services/api.ts` | API base URL, bearer-token attachment, and browser session helpers |
| `backend/src/routes/api.ts` | REST route handlers, validation, authorization, and workflow coordination |
| `backend/src/middleware/` | Authentication, role authorization, and API rate limiting |
| `backend/src/services/` | Prisma/Redis access, fare and route calculation, AI, and local RAG |
| `backend/src/models/` | Mongoose document models |
| `backend/src/utils/inputSanitization.ts` | Plain-text Unicode/control-character normalization and length-constrained Zod schemas |
| `backend/src/server.ts` | Express setup, error handling, startup probes, HTTP server, and Socket.IO |
| `prisma/schema.prisma` | Relational data model |
| `prisma/migrations/` | SQL migration history |
| `backend/src/tests/`, `frontend/tests/` | Vitest unit, API, and UI tests |

## 2. API conventions

- Base path: `/api/v1`
- Payloads and responses: JSON, except multipart uploads and server-sent events.
- Authentication: `Authorization: Bearer <access-token>` for protected routes.
- Validation: Zod request schemas; invalid JSON, uploads, validation failures,
  and application errors receive structured error responses.
- Plain-text fields are Unicode-normalized, stripped of unsafe control
  characters, trimmed, and length-checked after normalization.
- Main error shape: `{ "error": { "code": "...", "message": "..." } }`.
- Unknown routes return 404. Health is exposed at `GET /api/v1/health`.

### Route groups

| Group | Representative routes | Access |
|---|---|---|
| Identity | `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`; Google OAuth routes | Public login/register; bearer token for logout |
| Booking | `POST/GET /bookings`, `GET /bookings/:id`, `POST /bookings/:id/assign`, `/status`, `/cancel`, `/location`, `/review`, and `/invoice` | Role and ownership checks |
| Estimate | `POST /maps/route`, `POST /fare/calculate` | Public estimate endpoints |
| Partner | `/partners/register`, `/partners/available`, `/partners/me`, availability, earnings, and documents | Partner role for self-service; admin approval |
| Customer account | `/users/me`, profile updates, notification preferences | Authenticated user |
| Payment | `/payments/order`, `/payments/verify`, `/payments/webhook` | Customer ownership; webhook signature |
| Support and notifications | Ticket create/list/status; notification create/list/read/email | User ownership and admin role |
| AI and labs | `/ai/chat`, `/ai/stream`, `/ai/rag`, evaluation and system routes | Authenticated; selected routes admin-only |
| Admin | Dashboard, users, bookings, payments, partner approval, and support queue | Admin role |

See `docs/api/endpoints.md` and `backend/src/routes/api.ts` for the maintained
route inventory and request handlers.

## 3. Identity and authorization

Roles are `CUSTOMER`, `PARTNER`, and `ADMIN`. Registration/login use bcrypt
password hashing. Access JWTs carry the user identity and role; refresh-token
records store token hashes, expiry, and revocation state. The authentication
middleware verifies the token and attaches the validated identity to the
request. `authorize(...)` rejects roles not permitted by a route.

Partner-only operations additionally check partner profile state. A partner
must be approved and available before accepting a request. Administrators
approve partner accounts through protected admin routes.

## 4. Relational model

`prisma/schema.prisma` defines:

- `User` with role, password hash, notification preferences, and relations.
- `DeliveryPartner` as a one-to-one profile with verification, availability,
  vehicle type, and optional coordinates.
- `Booking` with customer, optional partner, free-text pickup/destination,
  parcel details, route metadata, status, and fare.
- `BookingStatusHistory` for ordered status events.
- `Payment`, `Review`, `PartnerDocument`, `RefreshToken`, and `SupportTicket`.
- `Address` is a standalone address model; current booking routes store address
  text directly rather than referencing `Address`.
- `backend/src/models/mongo.ts` includes `EmbeddedDeliveryExample` (embedded customer
  snapshot and parcel subdocuments) and `ReferencedDeliveryExample` (ObjectId
  references to separately stored customer and parcel models), with a compound
  index for customer delivery lookups. Unit tests validate both document shapes
  and the index declaration without requiring a live MongoDB server.

Indexes cover common user-role, customer-history, partner-status, open-booking,
payment-state, and support-queue lookups. Booking creation, assignment/state
updates, and payment updates use Prisma transactions in the PostgreSQL path
where applicable.

## 5. Booking and fare rules

### Status transitions

```text
PENDING   -> SEARCHING | ASSIGNED | CANCELLED
SEARCHING -> ASSIGNED | CANCELLED
ASSIGNED  -> ACCEPTED | CANCELLED
ACCEPTED  -> PICKED_UP | CANCELLED
PICKED_UP -> IN_TRANSIT | CANCELLED
IN_TRANSIT -> DELIVERED
DELIVERED, CANCELLED -> terminal
```

`bookingTransitions` is the transition allowlist. The API rejects invalid
transitions with a conflict response. Partner transitions are restricted to
the assigned partner; admins can perform authorized status changes.

### Create booking

1. Require a customer access token and parse `bookingSchema`.
2. Obtain route distance/duration/provider through `estimateDeliveryRoute`.
3. Calculate the fare using distance, weight, and parcel type.
4. Persist the booking and its initial `PENDING` history entry together when
   PostgreSQL is available.
5. In demo mode, store the record in process memory and identify that mode in
   the response.

### Assignment

In PostgreSQL mode, assignment conditionally updates only a booking with no
partner and an open `PENDING`/`SEARCHING` status, then writes status history in
the same transaction. A zero-row claim is treated as a conflict. The
in-memory fallback applies the same availability and open-status rules but does
not provide cross-process concurrency guarantees.

## 6. Route estimates and integrations

`estimateDeliveryRoute` uses Google Routes when `GOOGLE_MAPS_API_KEY` is
configured. It requests drive distance and duration, validates the response,
and uses a 10-second timeout. Provider failures produce explicit 502/504
application errors. Without the key it returns `{ distanceKm: 12, duration:
null, provider: "LOCAL_DEMO" }`. The UI must continue to label this as sample
data.

Razorpay order creation, signature verification, and webhook verification are
server-side. OAuth, Cloudinary uploads, and AI provider calls are credential
gated. AI tools are allowlisted and validate arguments; booking creation and
cancellation require explicit customer confirmation.

## 7. Input and output safety

`sanitizeTextInput` normalizes free text; it is not a universal HTML sanitizer.
Database values must remain parameterized through Prisma, and UI output must
use context-safe rendering (React escapes text; do not inject untrusted HTML).
The Technical Lab's input-safety endpoint demonstrates normalization and these
injection boundaries.

## 8. Persistence, cache, and errors

- Startup probes PostgreSQL; unavailable PostgreSQL selects explicit
  in-memory fallbacks for supported local workflows. Restarting loses this
  fallback state.
- Mongoose connects when `MONGODB_URI` is configured; document persistence is
  distinct from Prisma relational data.
- Redis is optional. When ready, its atomic counter backs shared rate limits
  and cache functionality; unavailable Redis uses the repository's defined
  local fallback behavior.
- Express middleware maps Zod, Multer, application, and malformed-JSON errors
  to structured responses; unexpected errors are logged and return a generic
  500 response.

## 9. Real-time tracking

Socket.IO authenticates the handshake using the access JWT. A client can join
`booking:<id>` only if `socketCanTrack` authorizes its user/role for the booking.
Partner location events are strict-schema validated (latitude/longitude ranges,
booking ID, and source), then checked by `socketCanShareLocation`. Approved
updates are emitted only to that booking room. Production rejects any source
other than `browser-geolocation`.

## 10. Configuration and local operation

Configuration is documented in `.env.example`; secrets belong in `.env` or the
deployment secret store, never in source control. Typical local commands:

```powershell
copy .env.example .env
npm install
npx prisma generate
npm run dev
```

Web: `http://localhost:3000`

API: `http://localhost:4000/api/v1`

Build/test commands are `npm run build`, `npm test`, and `npx prisma validate`.
External providers and durable database behavior require their services and
valid credentials.

## 11. Verification and known limits

Automated tests cover booking validation/assignment conflicts, auth and API
flows, rate limiting, route fallback, input normalization/injection boundaries,
MongoDB relationship schemas, local RAG, and frontend demonstrations for
JavaScript, responsive layout, and server rendering. The suite currently
contains 35 backend and 8 frontend tests.

The tests do not certify live Google, Razorpay, OAuth, Cloudinary, AI, Docker, or
production database behavior. SQL/Mongo teaching routes and AI evaluation
fixtures are not full query/evaluation platforms; scheduled job definitions are
not executed by a scheduler.
