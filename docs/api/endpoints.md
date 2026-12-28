# API Endpoints

Authentication:
- `POST /api/v1/auth/register`
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/refresh`
- `POST /api/v1/auth/logout`
- `GET /api/v1/auth/google`

Bookings:
- `POST /api/v1/bookings`
- `GET /api/v1/bookings`
- `GET /api/v1/bookings/:id`
- `POST /api/v1/bookings/:id/assign`
- `POST /api/v1/bookings/:id/status`
- `POST /api/v1/bookings/:id/cancel`
- `POST /api/v1/bookings/:id/location`
- `POST /api/v1/bookings/:id/review`

Payments, support and AI:
- `POST /api/v1/payments/order`
- `POST /api/v1/payments/verify`
- `POST /api/v1/payments/webhook`
- `GET /api/v1/bookings/:id/invoice`
- `POST /api/v1/uploads/parcel`
- `POST /api/v1/support/tickets`
- `GET /api/v1/support/tickets/mine`
- `GET /api/v1/support/tickets` (admin)
- `POST /api/v1/ai/chat`
- `GET /api/v1/ai/stream`
- `GET /api/v1/ai/rag`
- `GET /api/v1/ai/evaluations` (admin, executes local policy evaluation cases)
- `GET /api/v1/ai/evaluations/full` (admin)
- `GET /api/v1/ai/usage` (admin, process-lifetime token/cost summary)
- `GET /api/v1/system/sql-lab` (admin, executes queries when PostgreSQL is connected)
- `GET /api/v1/system/mongo-lab` (admin, executes aggregation/explain when MongoDB is connected)
- `GET /api/v1/partners/available` (short-lived Redis cache when connected)

Technical demonstrations:
- `GET /api/v1/technical-lab`
- `GET /api/v1/system/input-safety-demo`

All write endpoints use Zod validation and centralized error responses.
