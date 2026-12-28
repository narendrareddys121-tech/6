# Project Assessor Checklist

| Area | Evidence |
|---|---|
| REST, status codes, validation | backend/src/routes/api.ts; backend/src/server.ts |
| PostgreSQL, Prisma, transactions | prisma/schema.prisma |
| MongoDB CRUD/schema/aggregation models | mongodb/models |
| JWT and password hashing | backend/src/middleware/auth.ts; auth routes |
| RBAC | authorize(...) middleware |
| Rate limiting | server.ts |
| Redis | REDIS_URL and infrastructure/redis |
| Socket.IO | backend/src/server.ts |
| Payments | /payments/order sandbox mode + server verification notes |
| AI assistant | /api/v1/ai/chat; demo mode without API key |
| Technical lab | frontend/app/technical-lab/page.tsx |
| Tests | backend/src/tests/api.test.ts |
| Docker | docker-compose.yml and Dockerfiles |
| Refresh tokens | /auth/refresh and hash storage set |
| Upload handling | /uploads/parcel with Multer and MIME validation |
| Support workflow | SupportTicket model and API |
| AI streaming | /ai/stream server-sent events |
| RAG | /ai/rag local vector demonstration |
| Cron | infrastructure/cron/scheduledJobs.ts |

The payment and AI integrations remain explicit demo modes until credentials are
configured. They do not claim real external success without server-side evidence.
