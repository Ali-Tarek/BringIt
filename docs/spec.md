## **1. Planning** 

### **1.1 Problem and goal** 

BringIt connects customers in Egypt who want products from abroad with travellers coming to Egypt. They agree on a deal in chat, BringIt holds the payment, and the customer releases it at handover. 

**Portfolio goal:** a recruiter opens a live link, switches between English and Arabic, and completes an order with demo accounts. An interviewer can dig into transactions, concurrency, webhooks and the ledger. 

### **1.2 Users** 

|**Role**|**What they do**|
|---|---|
|Customer|Tops up the wallet, posts requests, chats, accepts a deal, gives the delivery code, reviews, disputes|
|Traveller|Browses requests, messages customers, proposes deals, delivers, withdraws money|
|Admin|Approves or rejects ID verifications, resolves disputes, processes refunds and withdrawals|



One account can be both customer and traveller. 

### **1.3 Scope** 

|**Must have**|**If time allows**|**Not in version 1**|
|---|---|---|
|Auth, English and Arabic with RTL,<br>requests, chat, deals, order states,<br>Paymob, ID and selfie verification,|Reviews, instant chat through a<br>hosted realtime service, email<br>notifications|Automated payouts, automatic face<br>matching or ID reading, trip listings and<br>automatic matching, mobile app,|
|delivery code, receipt upload, wallet,||commission|
|withdrawals, admin disputes|||



### **1.4 Success criteria** 

- A wallet is credited only by a verified Paymob webhook, and a repeated webhook credits nothing more. 

- A customer cannot reserve more than the available balance, even with parallel requests. 

- Two deals on one request accepted at the same moment produce one order. 

- The correct delivery code releases money exactly once. 

1 

- A traveller cannot withdraw more than the balance, even with parallel requests. 

- Every screen works in both languages. 

### **1.5 Risks and real-world limits** 

- **Legal:** holding money and keeping wallet balances is regulated. The Central Bank of Egypt licenses payment service providers under Law 194 of 2020. Keep test mode, show “demo, no real money”, and get legal advice before any real launch. 

- **No revenue:** with no commission, a real launch would have to absorb gateway and transfer fees. 

- **Customs:** the phone exemption for arriving passengers ended on 21 January 2026, with separate rules for tourists and Egyptians living abroad. Block phones, medicines, liquids, weapons and alcohol and show a customs disclaimer. 

- **Trust:** travellers buy the item themselves and never carry sealed packages from others. 

- **Deals outside the app:** chat makes it easy to arrange cash payment. Warn users that only in-app payments are protected. 

## **2. Product design** 

### **2.1 Main flow** 

Before using the steps below, both people must be verified (section 2.7). 

1. Customer tops up the wallet with any amount (for example 5,000 EGP) through Paymob. A verified webhook adds it to the balance. 

2. Customer posts a request: **product link, title, origin country, deadline** . 

3. A verified traveller opens the request and messages the customer. 

4. They discuss. The traveller sends a **deal card** in the chat: item price, delivery fee and delivery date. 

5. The customer accepts or declines. Accepting **reserves item price + delivery fee** from the wallet and creates the order. If the balance is too low, the app asks the customer to top up first. 

6. Traveller buys the item, adds the receipt, then marks it in transit. 

7. At handover the customer inspects the item and gives the traveller the 6-digit delivery code. 

8. The traveller enters the code. The full amount moves to the traveller’s wallet at once. 

9. Traveller requests a withdrawal (InstaPay, mobile wallet or bank). Admin marks it paid (simulated). 

### **2.2 Deals in chat** 

- Only the traveller creates a deal; only the customer accepts or declines it. 

- One conversation per request and traveller. One pending deal per conversation; to change terms, decline or withdraw it and send a new one. 

- A deal cannot be edited after it is sent, so the accepted terms are always provable. 

- The delivery date must be on or before the request deadline. 

### **2.3 Money rules** 

- Every amount is an **integer in piasters** , in EGP. 

2 

- Each user has one wallet, used both to pay as a customer and to earn as a traveller. 

- **Available** is what can be spent or withdrawn. **Held** is reserved for open orders. Example: top up 5,000, accept a 2,000 deal: available 3,000, held 2,000. 

- The reserved amount is item price + delivery fee. **Commission is zero.** 

- Release moves the held amount to the traveller’s available balance and is final. The code screen must say: give it only after you have checked the item. 

- **No cancel or refund after purchase.** The customer can cancel only while the order is FUNDED. Once the traveller adds the receipt (PURCHASED), the cancel button disappears and the server refuses with 409. Tell the customer this before they accept a deal. 

- After purchase, money returns only if an admin finds the traveller at fault: never delivered, or the item is wrong or damaged. Changing your mind is not a reason. 

- Before delivery, cancelling a FUNDED order returns the money to the available balance at once. 

- Adding a receipt image is required to mark an order PURCHASED, so a traveller cannot lock the money without proof. 

- Balances are calculated from the ledger, never stored as editable numbers. 

- Set a minimum and maximum top-up, for example 50 to 50,000 EGP. 

- **Regulation:** letting people deposit and withdraw money is stored-value activity. Use test mode only unless licensed or cleared by a lawyer. 

### **2.4 Order state machine** 

|**From**|**Event**|**By**|**To**|
|---|---|---|---|
|(accept deal)|balance reserved|customer|FUNDED|
|FUNDED|receipt added|traveller|PURCHASED|
|FUNDED|cancel before purchase, money<br>returned|either side|REFUNDED|
|PURCHASED|mark in transit|traveller|IN_TRANSIT|
|IN_TRANSIT|correct delivery code|traveller|COMPLETED|
|FUNDED, PURCHASED,<br>IN_TRANSIT|report a fault (no change of<br>mind)|either side|DISPUTED|
|DISPUTED|resolve|admin|COMPLETED or<br>REFUNDED|



Anything else is rejected with HTTP 409. If the customer receives the item but withholds the code, the traveller opens a dispute. 

### **2.5 Screens** 

|**Screen**|**Contents**|
|---|---|
|Landing|How it works, language switch, demo login, disclaimer|
|Register / Login|Email and password, or Continue with Google|
|Requests|List, country filter, new request form|



3 

|**Screen**|**Contents**|
|---|---|
|Chat|Conversations, messages, deal cards|
|Order|Status timeline, amounts, next action, delivery code (customer) or code entry (traveller)|
|Wallet|Available and held balance, top up, history, withdraw|
|Verification|Consent, upload ID front, ID back and selfie, see status|
|Dashboard|My requests and orders|
|Admin|Review ID verifications, disputes, withdrawals, refunds|



### **2.6 English and Arabic** 

- Use react-i18next with locales/en.json and locales/ar.json. No hard-coded text. Save the choice on the user and in localStorage. 

- When the language changes, set lang and dir on the html element. Use logical Tailwind classes (ms-, me-, ps-, pe-, start-, end-), never left or right. 

- Flip directional icons. Use a font with Arabic support, such as IBM Plex Sans Arabic or Cairo. 

- Format money and dates with Intl. Show user-written text with dir="auto" and do not translate it. 

- The API returns error codes; the interface translates them. 

### **2.7 Identity verification** 

1. The user reads what is collected and why, and ticks a consent box. 

2. They upload the front and back of the national ID and a selfie (the phone camera opens for the selfie). 

3. Status becomes PENDING. 

4. The admin views the three images side by side, checks that the ID is readable and the face matches, then approves, or rejects with a reason. 

5. A rejected user can submit again. An admin can revoke an approval. 

**Who needs it:** unverified users can register and browse, but must be approved before posting a request, messaging, accepting a deal or withdrawing. The server enforces this, not only the interface. 

**Warning for the live demo:** national ID and face images are sensitive. Egypt’s Personal Data Protection Law (151 of 2020) applies, its compliance grace period ended around 1 November 2026, and sensitive data needs a licence and explicit consent. So the public site must accept **sample images only** : show that warning above the upload, seed already-verified demo accounts, and never publish an admin login that can see other visitors’ uploads. 

## **3. Stack** 

|**Layer**|**Choice**|**Why**|
|---|---|---|
|Language|TypeScript, strict|One language on both sides|
|Frontend|React + Vite, React Router, TanStack|You already know React|
||Query||
|UI|Tailwind, shadcn/ui, React Hook Form|Fast to build; check each component in RTL|



4 

|**Layer**|**Choice**|**Why**|
|---|---|---|
|Languages|react-i18next|Standard translation library for React|
|Backend|Node.js LTS + Express|You know it; long-running server suits chat and jobs|
|Validation|Zod in a shared package|Same schema on client and server|
|Database|PostgreSQL (Neon) + Prisma|Transactions and constraints for money|
|Auth|Own JWT: short access token in<br>memory, rotating refresh token in<br>httpOnly cookie; argon2|Good interview material|
|ID and receipt images|A local Docker volume in development;<br>Cloudinary authenticated files (free<br>plan) in production|No AWS and no card needed; images never have<br>public links|
|Google sign-in|Google Identity Services button; server<br>checks the token with google-auth-<br>library|No Google password ever reaches your app|
|Payments|Paymob Intention API + Unified<br>Checkout|Card data never touches your server|
|Chat|Socket.IO|Instant messages and deal updates|
|Scheduled job|node-cron, also run on server start|Deletes old ID images|
|Wallet top-up|Paymob card and mobile wallet|Any amount the user chooses|
|Tests|Vitest + Supertest on a real Postgres;<br>Playwright for one full flow|Money paths and both languages|
|Containers|Docker + Docker Compose|Same database and runtime on your machine, in CI<br>and in production|
|Hosting and CI|Vercel (web), Render (API), Neon,<br>GitHub Actions|Check current free-tier limits|



**Skipped on purpose:** Next.js, microservices, Redis, Kafka and Kubernetes. A modular monolith fits this size. 

## **4. Technical design** 

### **4.1 Folders** 

<mark>AGENTS.md    .cursor/rules/    docs/ (spec.md, paymob/) apps/web/src/     features/{auth,requests,chat,orders,wallet,admin} apps/web/src/     locales/ (en.json, ar.json) apps/src/     modules/{auth,requests,chat,deals,orders, payments,wallet,admin} apps/prisma/ packages/shared/  Zod schemas and types</mark> 

Each module has routes → service → repository. Routes never call Prisma directly. 

### **4.2 API** 

|**Endpoint**|**Purpose**|
|---|---|
|POST /auth/{register,login,refresh,logout}|Sessions|
|POST /auth/google; POST /auth/google/link|Google sign-in and linking|



5 

|**Endpoint**|**Purpose**|
|---|---|
|GET, POST /requests; GET, PATCH /requests/:id|Requests|
|POST /requests/:id/conversations|Traveller starts a chat|
|GET, POST /conversations/:id/messages|Chat|
|POST /conversations/:id/deals|Traveller proposes|
|POST /deals/:id/{accept,decline,withdraw}|Deal decision|
|POST /wallet/topups|Create Paymob intention for an amount|
|GET /wallet/topups/:id|Top-up status|
|POST /webhooks/paymob|Verify and apply result|
|POST /orders/:id/{purchase,ship,release,cancel,dispute}|Transitions; release takes the code|
|GET /wallet; POST /withdrawals|Balance and withdrawal|
|POST, GET /verifications/me|Submit and check own verification|
|GET /admin/verifications/:id/files/:type|Admin streams one image|
|POST /admin/verifications/:id/{approve,reject,revoke}|Decision|
|/admin/{disputes,withdrawals}|Admin only|



### **4.3 Concurrency and reliability** 

- **Accept deal:** in one transaction lock the request row, then the customer row (SELECT … FOR UPDATE), check the request has no active order and the available balance is enough, mark the deal accepted, decline the others, create the order and move the money to held. 

- **Transitions:** UPDATE … WHERE id = ? AND status = ?. Zero rows means 409. 

- **Release:** verify the code, set COMPLETED and write the ledger in one transaction. A unique constraint blocks a second release. 

- **Withdraw:** lock the same user row, sum the wallet entries, then insert the withdrawal and ledger entries. 

- **Chat:** save the message first, then emit it to the conversation’s Socket.IO room. On reconnect, fetch missed messages over REST. 

- **Webhooks:** insert the event key first; a duplicate means already handled. All resulting writes share the transaction. 

### **4.4 Security** 

- Check ownership on every object, including conversations and messages. 

- Validate input with Zod. Accept only http/https links and never fetch them on the server. 

- Lock the delivery code after 5 wrong attempts, and rate-limit login and messaging. 

- Protect cookie-authenticated writes against CSRF (SameSite plus Origin check). 

- Authenticate the Socket.IO connection with the access token and check membership before joining a room. 

6 

- Serve the API under the web domain with a Vercel rewrite of /api/*, so the refresh cookie is samesite. Connect Socket.IO directly to the API host. 

- Secrets only in environment variables. 

#### **ID images:** 

- Accept only JPEG and PNG, check the real file type and a size limit, re-encode to strip metadata, and use random file names. 

- Encrypt before storing (AES-256-GCM, key in the environment). Store only the storage key in the database. 

- Serve images only through the admin endpoint, with no caching, and log every view. 

- Delete the images 30 days after the decision and keep only the status. Do not put them in logs, seed data or Git. 

#### **Storage setup:** 

- Create a free Cloudinary account. Put CLOUDINARY_URL in the server environment only; never expose the API secret to the browser. 

- Cloudinary files are public by default, so set the delivery type to **authenticated** on every upload and open files only through signed URLs. 

- Both ID and receipt images go through the StorageProvider interface; the database stores only the file key. 

- ID images: encrypt on the server, then upload as **raw** files. The admin endpoint downloads, decrypts and streams them. 

- Receipts: upload as authenticated images; the server gives signed URLs only to the customer, traveller and admin of that order. 

- Limit each image to 5 MB. Free-plan credits are shared by storage, bandwidth and transformations, so watch usage. 

#### **Sign in with Google:** 

- The server verifies the ID token’s signature, audience, issuer and expiry, and requires a verified email. Never trust an email sent by the browser. 

- Identify the Google user by the token’s sub value, not by email. 

- If the email already belongs to a password account, ask the user to log in with the password and then link Google. Do not link automatically. 

- After sign-in, issue the same access and refresh tokens as a normal login. ID verification is still required. 

- Create an OAuth client ID in Google Cloud Console, add your local and live web addresses as allowed origins, and set GOOGLE_CLIENT_ID. 

### **4.5 Docker** 

- **Daily work:** run only PostgreSQL in Docker and start web and API with pnpm, which keeps reload fast. 

- **Full stack check:** one command builds and runs database, API and web, so a reviewer can try the project without installing Node or Postgres. 

7 

- **Production:** deploy the API image to Render and keep Neon as the database. The web app stays on Vercel; its image is for local use. 

- **Tests:** CI starts a Postgres service, runs the tests, then builds both images. 

**docker-compose.yml** (at the repo root; the passwords are for local use only) 

<mark>services: db: image: postgres:17 environment: POSTGRES_USER: bringit POSTGRES_PASSWORD: bringit POSTGRES_DB: bringit ports: ["5432:5432"] volumes: [pgdata:/var/lib/postgresql/data] healthcheck: test: ["CMD-SHELL", "pg_isready -U bringit"] interval: 5s retries: 10 api: profles: [full]</mark> i <mark>build: { context: ., dockerfle: apps/api/Dockerf</mark> i <mark>le }</mark> i <mark>env_fle: .env</mark> i <mark>environment: DATABASE_URL: postgresql://bringit:bringit@db:5432/bringit ports: ["4000:4000"] depends_on: db: { condition: service_healthy } web: profles: [full]</mark> i <mark>build: { context: ., dockerfle: apps/web/Dockerf</mark> i <mark>le }</mark> i <mark>ports: ["8080:80"] depends_on: [api] volumes: pgdata:</mark> 

|**Command**|**Use**|
|---|---|
|docker compose up -d db|Daily development|
|docker compose --profile full up --build|Run everything at localhost:8080|
|docker compose down|Stop and keep data|
|docker compose down -v|Stop and delete the local database|



- Both Dockerfiles are multi-stage and build from the repo root, because they need packages/shared. 

- Use node:24-slim for building and running the API, and run it as a non-root user. 

- Serve the built web app with nginx, which forwards /api (removing that prefix, as the Vercel rewrite should too) and /socket.io (with upgrade headers) to the API. 

- Run prisma migrate deploy as a release step before the new API starts. 

- Add .dockerignore (node_modules, .env, .git). Never copy secrets into an image. 

8 

## **5. Database** 

### **5.1 Normal form** 

The schema targets **BCNF** : in every table, each dependency’s left side is a key. It suits this project because the data is small and money errors caused by duplicated values are costly. In practice: 

- Order totals are not stored. They come from the accepted deal, which never changes. 

- Wallet balances are not stored. They are summed from ledger entries. 

- The customer and traveller of an order are not copied into it; join orders → deals → conversations → requests. 

- orders.status repeats the latest order_events row. This is a deliberate cross-table copy for fast, safe transitions, and both are written in one transaction. 

### **5.2 Tables** 

#### **users** 

Every account. Purpose: identity, login, language preference and roles. 

<mark>id PK, name, email UNIQUE, password_hash NULL (Google-only accounts), preferred_locale, is_admin, created_at</mark> 

#### **id_verifications** 

One verification attempt. Purpose: admin review and proof of who is allowed to transact. A user is verified when they have an APPROVED row. 

<mark>id PK, user_id FK users, id_front_key NULL, id_back_key NULL, selfe_key NULL, status (PENDING, APPROVED, REJECTED, REVOKED),</mark> i <mark>rejection_reason NULL, consented_at, created_at, reviewed_at NULL, reviewed_by FK users NULL, fles_deleted_at NULL</mark> i <mark>partial UNIQUE (user_id) WHERE status IN ('PENDING','APPROVED')</mark> 

#### **verification_file_views** 

Each time an admin opens an ID image. Purpose: accountability. 

<mark>id PK, verifcation_id FK, admin_id FK users, f</mark> i i <mark>le_type, viewed_at</mark> 

#### **oauth_accounts** 

External sign-in identities. Purpose: connect a Google account to a user. 

<mark>id PK, user_id FK users, provider, provider_user_id, created_at UNIQUE (provider, provider_user_id), UNIQUE (user_id, provider)</mark> 

#### **refresh_tokens** 

One row per login session token. Purpose: rotate and revoke sessions. 

<mark>id PK, user_id FK, token_hash UNIQUE, expires_at, revoked_at NULL</mark> 

#### **countries** 

Origin countries with both names. Purpose: consistent, translatable country choice. 

<mark>code PK, name_en UNIQUE, name_ar UNIQUE</mark> 

#### **requests** 

A product a customer wants. Purpose: what travellers browse. 

<mark>id PK, customer_id FK users, product_url, title, country_code FK, deadline, created_at, closed_at NULL</mark> 

9 

#### **conversations** 

A private thread between a request’s customer and one traveller. Purpose: group messages and deals. 

<mark>id PK, request_id FK, traveller_id FK users, created_at UNIQUE (request_id, traveller_id)</mark> 

#### **messages** 

Chat messages. Purpose: negotiation and evidence in disputes. 

<mark>id PK, conversation_id FK, sender_id FK users, body, created_at</mark> 

#### **deals** 

An offer with fixed terms sent in a conversation. Purpose: the agreed price and date. 

<mark>id PK, conversation_id FK, item_price_minor, fee_minor, delivery_date, status (PENDING, ACCEPTED, DECLINED, WITHDRAWN), created_at partial UNIQUE (conversation_id) WHERE status = 'PENDING'</mark> 

#### **orders** 

An accepted deal being fulfilled, with its money reserved. Purpose: current state, receipt and delivery code. 

<mark>id PK, deal_id FK UNIQUE, status, delivery_code_encrypted, code_attempts, receipt_url NULL, created_at</mark> 

#### **order_events** 

History of every state change. Purpose: audit, timeline and disputes. 

<mark>id PK, order_id FK, actor_id FK users NULL (system/gateway), from_status NULL, to_status, created_at</mark> 

#### **topups** 

Each attempt to charge a wallet through Paymob. Purpose: link gateway transactions to users. The amount 

is stored because the user chooses it. 

<mark>id PK, user_id FK users, amount_minor, merchant_reference UNIQUE, provider_txn_id UNIQUE NULL, status (PENDING, PAID, FAILED), created_at</mark> 

#### **webhook_events** 

Raw gateway callbacks. Purpose: idempotency and debugging. 

<mark>id PK, event_key UNIQUE, payload, received_at, processed_at NULL</mark> 

#### **ledger_transactions** 

One money event. Purpose: group entries that must balance. 

<mark>id PK, type (TOPUP, HOLD, RELEASE, REFUND, WITHDRAWAL_REQUEST, WITHDRAWAL_PAID, WITHDRAWAL_REJECTED), topup_id FK NULL, order_id FK NULL, withdrawal_id FK NULL, created_at UNIQUE (type, topup_id), (type, order_id), (type, withdrawal_id)</mark> 

#### **ledger_entries** 

Debit and credit lines, insert only. Purpose: the source of truth for balances. 

<mark>id PK, transaction_id FK, account (GATEWAY_CASH, WALLET, HELD, WITHDRAWAL_PENDING), user_id FK NULL (set for WALLET), direction, amount_minor > 0</mark> 

#### **withdrawals** 

A traveller’s request to take money out. Purpose: track payout processing. Use fake destinations in the 

demo. 

<mark>id PK, user_id FK, method, destination, amount_minor,</mark> 

10 

<mark>status (PENDING, PAID, REJECTED), created_at, processed_at NULL, processed_by FK users NULL</mark> 

#### **disputes** 

A problem raised on an order. Purpose: admin decision and record. 

<mark>id PK, order_id FK, opened_by FK users, reason, resolution NULL, resolved_by FK users NULL, created_at, resolved_at NULL partial UNIQUE (order_id) WHERE resolved_at IS NULL</mark> 

#### **reviews** 

Rating after completion. Purpose: trust. The reviewed person is derived from the order. 

<mark>id PK, order_id FK, author_id FK users, rating, comment, created_at, UNIQUE (order_id, author_id)</mark> 

### **5.3 Ledger movements** 

|**Event**|**Debit**|**Credit**|
|---|---|---|
|Top-up confirmed|GATEWAY_CASH|Customer WALLET|
|Deal accepted|Customer WALLET|HELD|
|Release by code|HELD|Traveller WALLET|
|Cancel or refund|HELD|Customer WALLET|
|Withdrawal requested|WALLET|WITHDRAWAL_PENDING|
|Withdrawal paid|WITHDRAWAL_PENDING|GATEWAY_CASH|
|Withdrawal rejected|WITHDRAWAL_PENDING|WALLET|



Available balance = the user’s WALLET credits minus debits. Held balance = the total of that customer’s open orders. 

## **6. Paymob integration** 

### **6.1 How it works** 

1. Create a merchant account, switch the dashboard to Test mode, and copy the secret key, public key, HMAC secret and the test integration IDs for card and mobile wallet. 

2. The user enters an amount. Your server saves a PENDING top-up and creates an intention (POST /v1/intention/) with that amount in piasters, the integration IDs, billing data and a unique reference. 

3. Redirect to Unified Checkout using the public key and the returned client secret. 

4. Paymob posts the result to your notification URL. Verify the HMAC-SHA512 signature before doing anything. 

5. Check that amount, currency and reference match the top-up row, then mark it PAID and credit the wallet in one transaction. 

6. The redirect page only shows “checking payment” and polls your API. It never credits the wallet. 

Test and Live keys must not be mixed: a test secret key with a live integration ID makes intention creation fail. Webhooks need a public URL, so use your deployed API or a tunnel such as cloudflared or ngrok. 

11 

Top-ups use Paymob’s payment acceptance. Paymob Payouts is a different product for sending money out; version 1 keeps withdrawals manual. 

### **6.2 Sandbox credentials** 

From Paymob’s published skill file (source dated June 2026). Recheck in their docs, and never use them with live keys. 

|**Method**|**Values**|
|---|---|
|Mastercard|5123456789012346, name Test Account, expiry 01/39, CVV 123|
|Visa|4111111111111111, name Test Account, expiry 01/39, CVV 123|
|Mobile wallet|01010101010, MPIN 123456, OTP 123456|



### **6.3 Give Cursor the real documentation** 

AI tools often invent payment fields or mix the old Paymob flow (auth token, order, payment key, iframe) with the new one. Before the payment prompt, copy the reference files from github.com/PaymobAccept/Paymob-AI-Integration-Skill (folder skills/paymob-integration) into docs/paymob/, and check them against developers.paymob.com. Put them in the prompt with @docs/paymob. 