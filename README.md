# BringIt

BringIt is a marketplace demo for customers in Egypt who want products carried by travellers already coming home. A customer posts a request, agrees a deal in chat, and the payment stays held until handover.

This repository is a portfolio project. Payments run in **Paymob TEST mode only**. The product uses demo money and is not a licensed payment service.

The source of truth for product and technical decisions is [`docs/spec.md`](docs/spec.md).

## Features

- English and Arabic UI with RTL support
- Email/password and Google sign-in
- ID and selfie verification, reviewed by an admin
- Product requests with country filters and pagination
- Real-time chat, deal cards, and order fulfilment
- Wallet top-up through Paymob Unified Checkout
- Held funds released by a 6-digit delivery code
- Manual withdrawals, disputes, and admin review
- Integer money in Egyptian piasters, with balances derived from a ledger

## Stack

| Layer | Choice |
| --- | --- |
| Language | TypeScript, strict |
| Web | React, Vite, React Router, TanStack Query, Tailwind, shadcn/ui, react-i18next |
| API | Express, Prisma, PostgreSQL, Socket.IO |
| Shared | Zod schemas in `packages/shared` |
| Auth | Short-lived JWT access token, rotating refresh cookie, argon2 |
| Files | Local disk in development; Cloudinary authenticated files in production |
| Payments | Paymob Intention API and Unified Checkout |
| CI | GitHub Actions |

## Repository layout

```text
apps/web          React client
apps/api          Express API, Prisma contract, migrations, seed
packages/shared   Shared Zod schemas and types
docs/             Product spec and Paymob notes
```

Each API module follows routes → service → repository. Routes do not call Prisma directly.

## Prerequisites

- Node.js 24.11 or newer
- pnpm 12
- Docker, for PostgreSQL
- Paymob TEST keys if you want to top up a wallet locally

## Local setup

1. Start PostgreSQL:

```bash
docker compose up -d db
```

The database listens on host port `5433`.

2. Install dependencies and prepare the API environment:

```bash
pnpm install
copy apps\api\.env.example apps\api\.env
```

On macOS or Linux, use `cp apps/api/.env.example apps/api/.env`. Fill in secrets before starting the API. Never commit `.env` files.

3. Emit the Prisma contract, apply migrations, and seed demo data:

```bash
pnpm --filter @bringit/api prisma:emit
pnpm --filter @bringit/api prisma:migrate
pnpm --filter @bringit/api prisma:seed
```

4. Start the web app and API:

```bash
pnpm dev
```

The Vite app runs at `http://localhost:5173`. The API runs at `http://localhost:4000`.

To run the full stack in Docker, including the production-style web image:

```bash
docker compose --profile full up --build
```

That stack is served at `http://localhost:8080`.

## Environment

Copy the examples and replace placeholders:

- [`apps/api/.env.example`](apps/api/.env.example)
- [`apps/web/.env.example`](apps/web/.env.example)

Important API values:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_ACCESS_SECRET` | Access-token signing secret, at least 32 characters |
| `FILE_ENCRYPTION_KEY` | 32-byte hex key for ID files and delivery codes |
| `WEB_ORIGIN` | Allowed browser origin |
| `GOOGLE_CLIENT_ID` | Google Identity Services client ID |
| `PAYMOB_*` | Paymob TEST credentials |
| `API_PUBLIC_URL` | Public API URL used for Paymob webhooks |

Paymob cannot deliver webhooks to `localhost`. For a local top-up to credit the wallet, expose the API with a tunnel and set `API_PUBLIC_URL` to that public URL.

The web app uses `VITE_GOOGLE_CLIENT_ID` for Google sign-in.

## Demo accounts

Seeded accounts use the password `DemoPass123!`.

| Account | Role |
| --- | --- |
| `customer@bringit.local` | Verified customer |
| `customer.ar@bringit.local` | Verified customer, Arabic locale |
| `traveller@bringit.local` | Verified traveller |
| `traveller.ar@bringit.local` | Verified traveller, Arabic locale |
| `both@bringit.local` | Customer and traveller |

The landing page can sign in the English demo customer or traveller. Admin credentials are not published.

The live demo accepts **sample ID images only**. Do not upload a real national ID or a photo of your face.

## Paymob TEST checkout

Use Paymob TEST keys only. Published sandbox cards:

| Method | Values |
| --- | --- |
| Visa | `4111111111111111`, name `Test Account`, expiry `01/39`, CVV `123` |
| Mastercard | `5123456789012346`, name `Test Account`, expiry `01/39`, CVV `123` |
| Mobile wallet | `01010101010`, MPIN `123456`, OTP `123456` |

A wallet is credited only after an HMAC-verified Paymob webhook. The browser return page never credits the balance.

## Scripts

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Start web and API in watch mode |
| `pnpm lint` | Lint the monorepo |
| `pnpm typecheck` | Typecheck every package |
| `pnpm test` | Run unit and API tests |
| `pnpm --filter @bringit/api prisma:migrate` | Apply database migrations |
| `pnpm --filter @bringit/api prisma:seed` | Seed demo users and requests |

API tests expect PostgreSQL to be reachable through `apps/api/.env`.

## Money and order rules

- Amounts are integer piasters in EGP. There is no commission.
- Totals and wallet balances are derived; they are not stored as columns.
- Order status changes only through `apps/api/src/modules/orders/state-machine.ts`.
- Accepting a deal locks the customer row and reserves item price plus delivery fee.
- Withdrawals lock the user row and refuse amounts above the available balance.

## Deployment

The intended production layout is:

- Web: Vercel
- API: Render, using `apps/api/Dockerfile`
- Database: Neon PostgreSQL

Set production secrets in the host, not in Git. After the API is live, run migrations and seed the demo data. Configure `WEB_ORIGIN`, `API_PUBLIC_URL`, Cloudinary, and Paymob TEST credentials, and point the Paymob notification URL at `https://<api-host>/webhooks/paymob`.

## License

This project is a portfolio demo. It is not offered as a production payment or logistics service.
