# PICKUP

AI-powered smart pickup and delivery platform for the Bengaluru initial demo.

## Run locally

```powershell
copy .env.example .env
npm install
npx prisma generate
npm run dev
```

Open `http://localhost:3000`. The API is at `http://localhost:4000/api/v1`.

## Docker

```powershell
copy .env.example .env
docker compose up --build
```

## Tests

```powershell
npm test
npm run build
npx prisma validate
```

## Credential modes

- Without AI credentials, `/api/v1/ai/chat` returns a clearly labeled demo response.
- Without Razorpay credentials, `/payments/order` returns a clearly labeled sandbox order description.
- Socket location updates are explicitly marked `simulated: true`.
- Google OAuth, Cloudinary and Redis require environment configuration before live use.
- Role dashboards, tracking, booking history, notifications, profile, payment and AI assistant routes are included.
