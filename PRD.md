# PICKUP Product Requirements Document

**Status:** Current MVP scope

**Product:** PICKUP local pickup and delivery

**Initial service area:** Bengaluru

**Last updated:** 2026-12-28

## 1. Product summary

PICKUP is a web platform for requesting and managing local parcel deliveries.
Customers provide pickup/destination and parcel details, review an estimate,
create and track a booking, and access payment, invoice, and support flows.
Verified delivery partners accept requests and advance delivery status.
Administrators oversee partner approval, bookings, payments, and support.

The application includes an AI-assisted delivery interface and technical
demonstrations, but provider-backed AI and several third-party integrations are
optional and credential-gated. The product must disclose when local demo data
is used.

## 2. Problem and opportunity

Customers need a straightforward way to request a nearby delivery and understand
the expected cost before committing. Partners need a clear workflow for
availability, accepting work, and reporting progress. Support and administrators
need visibility into customer issues and operational state.

## 3. Users

### Customer
- Creates an account and manages basic profile/preferences.
- Enters a delivery route and parcel details.
- Reviews a fare estimate before placing a request.
- Checks booking status, payment state, invoice, and support history.

### Delivery partner
- Registers a partner profile and submits required information.
- Waits for administrator approval.
- Sets availability, accepts eligible requests, and advances status.
- May share device location for an assigned delivery after granting browser
  permission.

### Administrator
- Approves partner accounts.
- Reviews bookings and payments.
- Triage/updates support tickets and views operational summaries.

## 4. Product goals

1. Make the customer booking path clear, responsive, and understandable on
   mobile and desktop.
2. Show route/fare information before confirming a delivery request.
3. Keep booking assignment and status changes authorized and auditable.
4. Give customers and partners visible progress information.
5. Make support and administration workflows accessible through role-protected
   pages.
6. Clearly distinguish live provider results from sample/demo behavior.

## 5. Functional requirements

### Accounts and access
- **FR-01:** Customers and delivery partners can register and sign in.
- **FR-02:** The system supports customer, partner, and admin roles.
- **FR-03:** Protected data and actions require authentication; role-specific
  and ownership rules are enforced by the API.
- **FR-04:** Customers can update profile and notification preferences.

### Booking
- **FR-05:** Customers can enter pickup, destination, parcel type, weight, and
  optional delivery notes.
- **FR-06:** Customers can request route distance/duration and fare estimates
  before creating a booking.
- **FR-07:** The UI labels the no-Maps 12 km estimate `LOCAL_DEMO`; it must not
  present it as a real route.
- **FR-08:** Creating a booking requires a signed-in customer and returns a
  booking identifier, fare, status, and route metadata.
- **FR-09:** Customers can view their booking history, status history, tracking,
  and invoice.
- **FR-10:** Eligible bookings can be cancelled; invalid status transitions
  must be rejected.

### Partner operations
- **FR-11:** Administrators can approve partner profiles.
- **FR-12:** Only an approved partner can become available and accept an open
  request.
- **FR-13:** Only the assigned partner or an authorized administrator can
  advance a booking.
- **FR-14:** Partners can share browser GPS for an assigned booking after
  granting permission; the customer sees status/location updates scoped to
  that booking.

### Payments, support, and assistance
- **FR-15:** Customers can request an order and verify payment through the
  backend; the server must validate provider signatures.
- **FR-16:** The system must not claim a payment succeeded when provider
  credentials or verification are missing.
- **FR-17:** Customers can submit and view their own support tickets.
- **FR-18:** Administrators can view the support queue and update ticket
  status.
- **FR-19:** The assistant may provide delivery guidance and invoke allowlisted
  tools; consequential booking/cancellation actions require explicit customer
  confirmation.

## 6. Non-functional requirements

- **Usability:** Responsive layouts, readable forms, keyboard focus visibility,
  labels, pending states, and actionable error messages.
- **Security:** Password hashing, signed tokens, role/ownership checks,
  validated input, rate limiting, upload restrictions, and server-side payment
  verification.
- **Data integrity:** Relational constraints and transactional writes for
  selected booking/payment operations when PostgreSQL is available.
- **Reliability:** Provider/database failures should be surfaced explicitly.
  Demo fallbacks must identify themselves and must not mimic confirmed
  third-party success.
- **Maintainability:** Versioned API routes, Prisma migrations, focused tests,
  and separate provider adapters.
- **Privacy:** Location is shared only after user permission and only within an
  authorized booking context.

Production SLOs, retention schedules, and jurisdiction-specific privacy
requirements require product/operator approval; they are not established by
this MVP document.

## 7. Success measures

Recommended product measurements (to instrument and baseline before setting
targets):

- Booking form completion and estimate-to-booking conversion.
- Booking creation and assignment success/error rate.
- Time from request to partner assignment and delivery completion.
- Payment verification success/failure rate by provider mode.
- Support ticket volume and time to resolution.
- Percentage of sessions using live provider data versus demo fallback.

## 8. MVP acceptance criteria

- A customer can enter a route and parcel details, get an estimate, and see an
  explicit local-demo label when Maps is not configured.
- An unauthenticated customer receives a clear sign-in/account path instead of
  a silent or misleading booking result.
- An authenticated customer can create a booking and access its tracking and
  invoice screens.
- An unapproved partner cannot accept work; a booking cannot be assigned to two
  partners through the PostgreSQL path.
- Booking state changes follow the allowed transition graph and appear in
  status history.
- Payment remains unconfirmed until a valid provider signature is checked.
- Customer support tickets are ownership-scoped; administrators can manage
  ticket status.
- Frontend/backend builds and automated tests pass for the verified local
  configuration.

## 9. Out of scope or incomplete

- Nationwide service coverage, live geocoding/route quality without provider
  credentials, and location-based partner ranking.
- Production-grade multi-region deployment, operational SLOs, and full
  observability.
- Live model evaluation, persisted AI cost accounting, provider embeddings,
  and fully generated RAG answers.
- Executable SQL/Mongo teaching labs and a production scheduler for the listed
  cron jobs.
- Treating in-memory demo data, static examples, or sandbox payment responses
  as durable production features.

## 10. Dependencies and product constraints

Live route estimates require Google Maps Routes credentials; payments require
Razorpay configuration; OAuth, uploads, and live AI each require their
respective providers. PostgreSQL is required for durable relational state.
Selected local workflows may use volatile in-memory fallback data when
PostgreSQL is unavailable, and therefore are not suitable for production
operation without a working database.
