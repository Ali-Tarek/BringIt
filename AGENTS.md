# BringIt

Customers in Egypt order products carried by travellers. Portfolio demo,
Paymob TEST mode only. docs/spec.md is the source of truth.

# Stack

TypeScript strict. apps/web: React, Vite, TanStack Query, react-i18next
(en, ar), Tailwind, shadcn/ui. apps/api: Express, Prisma, PostgreSQL,
Socket.IO. packages/shared: Zod schemas.

# Commands

docker compose up -d db (database for dev and tests)
pnpm install
pnpm --filter @bringit/api prisma:emit
pnpm --filter @bringit/api prisma:migrate
pnpm --filter @bringit/api prisma:seed
pnpm dev
pnpm test
pnpm lint
pnpm typecheck

# Hard rules

- Money is integer piasters in EGP. No commission.
- Do not store totals or balances; derive them.
- Order status changes only through orders/state-machine.ts.
- Wallets are credited only from an HMAC-verified webhook.
- Reserving and withdrawing lock the user row and check the balance.
- No hard-coded UI text: add every key to en.json AND ar.json.
- Ask before adding a dependency or changing the schema design.
- If the spec is unclear or wrong, ask. Do not guess.
- Never edit applied migrations or commit secrets.
