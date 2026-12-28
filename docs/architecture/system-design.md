# PICKUP System Architecture

```text
Browser / Next.js
       |
       | HTTPS REST + Socket.IO
       v
Express API -> PostgreSQL (Prisma) for users, bookings, payments
       |       MongoDB (Mongoose) for chat, notifications, logs
       |       Redis for caching, rate limits and temporary state
       v
Razorpay / Google OAuth / Cloudinary / AI provider
```

The frontend owns presentation and routing. The Express backend owns authorization,
validation, business rules and payment verification. PostgreSQL stores normalized
business records; MongoDB stores event-oriented or flexible documents.
