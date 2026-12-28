# Viva Quick Guide

- **REST:** resource-oriented `/api/v1/bookings`, JSON requests, correct HTTP statuses.
- **Authorization:** JWT contains only identity and role; middleware checks role before action.
- **Transactions:** payment plus booking state changes should run together in a Prisma transaction.
- **MongoDB:** chat and notifications are flexible event documents instead of normalized SQL tables.
- **Redis:** caching and temporary delivery state reduce database pressure.
- **Real-time:** Socket.IO rooms isolate tracking updates to a specific booking.
- **AI safety:** confirmation is required before a tool may create a booking.
- **Payments:** never trust a browser payment callback; verify the provider signature server-side.
