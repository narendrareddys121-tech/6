# PICKUP Assessor Checklist

## Before the demonstration
- [ ] Install the workspace dependencies and run `npx prisma generate`.
- [ ] Run `npm run build` and `npm test`; current verified result is 35 backend tests and 8 frontend tests passing.
- [ ] Start both services with `npm run dev`. The frontend runs at `http://localhost:3000`; the API health endpoint is `http://localhost:4000/api/v1/health`.
- [ ] Check `/status` and explain which integrations are connected, unavailable, or in demo mode.
- [ ] Do not present fallback data or unconfigured provider integrations as live production services.

## Suggested walkthrough
1. Register a customer, sign in, and open **New delivery**.
2. Enter pickup and destination addresses and calculate an estimate. Without `GOOGLE_MAPS_API_KEY`, the UI explicitly identifies the fixed 12 km value as a sample route. The quote is still calculated using the selected parcel and weight.
3. Create a booking and follow its status/tracking, payment, and invoice links. Payment requires configured provider credentials to complete externally.
4. Open notification preferences and support. Show a support ticket in the customer history and the admin support queue.
5. Register/sign in as a partner after approval, accept an available request, advance its allowed status, and share device location only after granting browser permission.
6. Open the Technical Lab to run the JavaScript, NoSQL relationship, input-safety, responsive-layout, SSR, and Git workflow demonstrations.

## Evidence and scope boundaries
- The 57 named concepts and per-concept status are in [docs/assessor/coverage-57.md](./docs/assessor/coverage-57.md).
- The implementation summary and unfinished/credential-dependent work are in [docs/assessor/implementation-status.md](./docs/assessor/implementation-status.md).
- The supplied specification says both “63 concepts / 25 mandatory” and “19 mandatory + 38 optional.” The detailed prompt names 57. Six missing mandatory concept names remain unspecified and are not represented as completed.
- Builds and automated tests passing locally do not certify Docker deployment, external provider credentials, production readiness, or unavailable database services.
