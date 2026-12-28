# PICKUP High-Level Design

**Status:** Current implementation

**Product:** Bengaluru-focused local pickup and delivery

**Last updated:** 2026-12-28

## 1. Purpose

PICKUP provides a web experience for customers to request local deliveries,
delivery partners to accept and fulfill requests, and administrators to manage
partners and support. This document describes the deployed code structure and
its explicit demo/provider boundaries; it is not a claim of production readiness.

## 2. System context

```mermaid
flowchart LR
  C[Customer browser] -->|HTTPS REST| W[Next.js web app]
  P[Partner browser] -->|HTTPS REST and Socket.IO| W
  A[Admin browser] -->|HTTPS REST| W
  W -->|REST /api/v1| API[Express API]
  W <-->|Authenticated Socket.IO| API
  API --> PG[(PostgreSQL / Prisma)]
  API --> M[(MongoDB / Mongoose)]
  API --> R[(Redis)]
  API --> MAPS[Google Routes API]
  API --> PAY[Razorpay]
  API --> IDP[Google OAuth]
  API --> FILES[Cloudinary]
  API --> AI[OpenAI-compatible AI provider]
```

The Next.js App Router application provides customer, partner, and administrator
screens. The Express service owns identity checks, request validation, business
rules, data access, provider calls, and payment verification. REST is used for
request/response workflows; Socket.IO provides booking-scoped tracking updates.

## 3. Main components

| Component | Responsibility |
|---|---|
| Next.js frontend | Responsive pages and forms for account access, estimates, bookings, tracking, invoices, payments, partner work, support, and admin tasks |
| Express API | Versioned REST API, validation, authorization, booking rules, provider adapters, and centralized errors |
| PostgreSQL / Prisma | Relational business data: users, partner profiles, bookings, status history, payments, reviews, documents, refresh tokens, and support tickets |
| MongoDB / Mongoose | Flexible/document-oriented application data such as chat messages and notifications |
| Redis | Shared rate-limit counters and fare-cache support when available |
| Socket.IO | Authenticated booking rooms for location and tracking events |
| External providers | Optional Google Routes, Google OAuth, Razorpay, Cloudinary, and OpenAI-compatible AI services |

## 4. Core request flows

### 4.1 Estimate and create a delivery

1. The customer enters pickup, destination, parcel type, and weight in the web
   form.
2. The browser requests `POST /api/v1/maps/route`, then calculates a fare with
   `POST /api/v1/fare/calculate`.
3. If Google Routes is configured, the API requests driving distance and
   duration. Without a Maps key it returns a fixed 12 km `LOCAL_DEMO` route,
   which the UI labels as sample data.
4. An authenticated customer submits `POST /api/v1/bookings`. The API validates
   the request, obtains route information again, calculates the fare, creates a
   `PENDING` booking, and records its initial status history.

### 4.2 Assignment and delivery

1. An approved partner sets availability and views open requests.
2. The partner accepts a request. With PostgreSQL, a conditional transactional
   update claims the unassigned booking, preventing two partners from winning
   the same request.
3. The partner advances the booking through allowed states. Each successful
   transition adds status history.
4. For location sharing, the partner grants browser geolocation permission.
   The authenticated socket may send validated coordinates only for an
   authorized booking. Production rejects simulated location sources.

### 4.3 Payment

The API creates Razorpay orders only when credentials are configured. Payment
verification is performed server-side using the provider signature; the browser
is not authoritative. Without credentials, the API reports an explicit
unconfigured/sandbox state and does not claim a live payment.

## 5. Data and persistence

PostgreSQL is the source of truth for relational business workflows when it is
reachable. Prisma schema changes are versioned in `prisma/migrations/`.
MongoDB stores flexible documents. Redis is optional and is used for shared
rate limiting and cache operations.

For local development, selected user, booking, preference, and support flows
have in-memory demo behavior when PostgreSQL is unavailable. This state is
volatile and must not be used as durable production storage. The API reports
persistence/provider modes where applicable.

## 6. Security and reliability

- Protected routes verify signed bearer tokens; role middleware enforces
  customer, partner, and admin access.
- Request schemas are validated with Zod. Helmet, CORS configuration, request
  size limits, upload limits, rate limiting, and centralized error responses
  provide additional controls.
- Booking reads and tracking rooms are scoped to the customer, assigned partner,
  or administrator. Location payloads are range-checked and booking-authorized.
- Payment signatures are checked server-side with timing-safe comparison.
- Provider calls have bounded timeouts where implemented and return explicit
  errors rather than fabricated live results.
- Health and integration-status endpoints support local diagnostics.

## 7. Deployment view

The workspace contains Dockerfiles and a Docker Compose definition for the web
app, API, PostgreSQL, MongoDB, and Redis. Local development uses port 3000 for
Next.js and 4000 for the API. Runtime deployment still requires secure
environment configuration, database migrations, provider credentials as needed,
and validation in the target environment.

## 8. Current constraints

- Google Routes, Google OAuth, Razorpay, Cloudinary, and live AI behavior require
  credentials; their live integrations have not been certified here.
- The fixed-distance route is sample data, not a real route.
- In-memory persistence is a development fallback, not durable.
- Redis, SQL/Mongo teaching examples, live model evaluation/cost persistence,
  and scheduled job execution have documented partial or example-only areas.
- Local build/test success does not establish availability, security, or
  production readiness for a deployed system.
