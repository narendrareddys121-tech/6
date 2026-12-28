# Database Documentation

## PostgreSQL
Normalized business records use PostgreSQL and Prisma:

- `User` owns customer, partner and admin roles.
- `DeliveryPartner` has a one-to-one relationship with a partner user.
- `Booking` references one customer and optionally one partner.
- `BookingStatusHistory` is append-only status evidence.
- `Payment` uses a unique booking relationship and provider identifiers.
- `Review`, `PartnerDocument`, `RefreshToken` and `SupportTicket` are separate entities.

Primary keys use CUID/text IDs. Foreign keys enforce ownership relationships.
Composite indexes support role/time, customer/history and booking status queries.

## MongoDB
Mongoose collections are used for high-volume or flexible event data:

- `ChatMessage`: conversationId, role, content and timestamp.
- `Notification`: userId, type, body and read state.
- `AiConversation`: conversation messages and token/cost metadata.
- `ActivityLog`: actor, action, target and TTL cleanup metadata.
- `SupportConversation`: support thread and messages.

Embedded arrays are used where a document is read atomically (AI conversation
messages). References are used where independent lifecycle or cross-document
queries are required (notification user IDs).
