# PICKUP Viva Questions

## Architecture and APIs

**Why separate the frontend and backend?**

The Next.js app owns presentation and client navigation; the Express API owns authentication, validation, business rules, integrations, and persistence. The browser calls versioned `/api/v1` routes.

**How are API errors represented?**

Routes validate request data and raise application errors. Central middleware translates those errors into consistent HTTP status codes and JSON responses.

**What is the purpose of REST status codes?**

They let clients distinguish successful creation, invalid input, missing resources, unauthorized access, and server failures without interpreting arbitrary response text.

## Data and security

**Why use PostgreSQL and Prisma for bookings?**

Bookings have structured relations to customers and partners, constrained states, and transactional operations. Prisma provides typed access and migrations for that relational model.

**Where is MongoDB useful in this application?**

Flexible chat and notification documents fit MongoDB. The app also has an in-memory demo fallback, which must not be confused with durable Mongo persistence.

**How are passwords protected?**

Passwords are hashed with bcrypt; the stored value is not the user's plaintext password.

**What does JWT middleware do?**

It verifies a signed token and provides the authenticated identity and role to routes. Authorization checks then enforce the role required for an action.

**Why is a browser payment callback not trusted?**

Browser input can be modified. The backend must verify the payment provider's signature before treating a payment as successful.

**What does rate limiting protect?**

It limits repeated requests to reduce abuse and resource exhaustion. Redis provides shared counters when available; the process-local fallback does not coordinate across instances.

## Booking, maps, and real-time updates

**How is a delivery estimate calculated?**

The UI requests route distance, then calculates fare using distance, parcel type, and weight. Booking creation recalculates and stores route metadata server-side.

**What happens without Google Maps credentials?**

The app returns a clearly labeled `LOCAL_DEMO` estimate using a fixed 12 km distance. It is not a real route or travel time.

**How does the partner tracking flow work?**

An authorized partner can share browser geolocation after granting permission. Authenticated Socket.IO rooms scope updates to a booking; production rejects simulated location sources.

**Why use a database transaction for booking operations?**

Operations such as creating/assigning bookings can update related records together. A transaction prevents partial state when an operation fails, assuming a working transactional database is configured.

## AI and evaluation

**How does the local RAG demo retrieve information?**

It represents local delivery guidance with sparse TF-IDF vectors and ranks results using cosine similarity. Its answer is extractive, not a provider-generated response.

**Why require confirmation before an AI tool creates a booking?**

Creating a delivery is a consequential action. The user must confirm the displayed details before the server executes the allowlisted tool.

**Does prompt-injection filtering guarantee safety?**

No. Pattern checks and tool allowlists are defense-in-depth measures, not a complete solution. Inputs, tool arguments, permissions, and outputs still need validation.

**Are the model evaluation cases actually run against a live model?**
No. The current evaluation list is fixture data; live provider evaluation is incomplete and requires credentials and an execution harness.

## Frontend, JavaScript, and engineering workflow

**What does the hoisting demonstration prove?**

A function declaration can be invoked in its scope before its textual declaration. The Technical Lab runs this example rather than only showing a definition.

**When would you use a callback versus a Promise?**

Callbacks pass a completion function to an asynchronous operation. Promises represent a future result and compose with `then` or `async`/`await`; the Technical Lab runs both styles.

**When should a MongoDB relationship be embedded or referenced?**

Embed small, bounded data that is read and updated with its parent. Reference shared, independently managed, or unbounded entities to avoid duplicated or growing parent documents.

**How is responsive behavior implemented?**

CSS media queries change navigation and grid columns at tablet/mobile breakpoints. The Technical Lab reports the current viewport, and its cards reflow from three to two to one column.

**Where is server-side rendering demonstrated?**

`/status` is an async Next.js server component that performs no-store API requests and renders a server-generated timestamp for each request.

**What does the Git workflow automate?**

GitHub Actions runs Prisma client generation, the workspace build, and tests for pushes and pull requests to `main`. Review and merge policy is documented separately; CI does not replace code review.

**Does input normalization alone prevent XSS or SQL injection?**

No. Normalization removes unsafe control characters and validates lengths. SQL still uses parameterized Prisma operations, and rendered text uses React's contextual escaping; untrusted HTML must not be injected.

## Testing and honest limitations

**What is covered by the automated tests?**

Backend unit and API tests cover validation, authentication, rate limiting, booking protections, AI confirmation, local retrieval, and route fallback. The frontend suite currently has a landing-page smoke test.

**What must be configured for a production deployment?**

Working database and Redis services, provider credentials as needed, secure environment configuration, migrations, monitoring, and a verified deployment/runtime. Local build success alone does not provide these.

**Which concepts remain examples or partial implementations?**

The SQL/Mongo lab routes and model-evaluation list are examples, scheduled jobs are not run by a scheduler, and several external integrations are credential-gated. Consult the 57-concept matrix for exact status.
