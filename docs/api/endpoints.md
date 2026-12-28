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
- `POST /api/v1/uploads/parcel`
- `POST /api/v1/support/tickets`
- `GET /api/v1/support/tickets`
- `POST /api/v1/ai/chat`
- `GET /api/v1/ai/stream`
- `GET /api/v1/ai/rag`
- `GET /api/v1/ai/evaluations`

All write endpoints use Zod validation and centralized error responses.
