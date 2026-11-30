# FormLever (v3)

A form-backend SaaS in the style of Web3Forms. A developer signs up, creates a
form, and gets an access key plus one line of HTML. When a visitor submits the
form on the developer's website, the submission is stored, shown in a
dashboard, exported to CSV, and delivered to the developer over email,
WhatsApp and Telegram (deliveries are queued to an outbox file until real
provider keys are configured, see below). Submitters can get an automatic
reply, and forms can accept file uploads. "FormLever" is a placeholder name;
rename it freely.

v3 adds the two things v2 lacked: a **permanent hosted database** (Neon
Postgres over HTTP, so sessions and data survive serverless instances) and
**Paddle payments** (Pro checkout via Paddle.js plus a signature-verified
webhook that flips plans automatically). Both are environment-gated: with no
`DATABASE_URL` the app uses a local SQLite file exactly as before, and with no
Paddle env the upgrade buttons honestly show "Pro checkout is being set up".

## Run it locally

Requirements: Node.js 22 or newer (uses the built-in `node:sqlite`, so there
are **zero npm dependencies** and nothing to install).

```bash
cd ~/workspace/form-tool-deploy
node server.js
# then open http://localhost:3000
```

Optional: `PORT=8080 node server.js` to use a different port.

## Demo account

- Email: `demo@example.com`
- Password: `demo12345`

The demo account owns one form, "Landing page demo". The demo form on the
landing page is wired to that form's real access key, so anything submitted
there shows up in the demo dashboard. (Change this password before any real
use; it exists only so the product can be shown quickly.)

## Architecture (7 lines)

1. `server.js` is a thin `node:http` wrapper; all routing lives in `app.js` (which `api/index.js` re-exports for Vercel). No framework, no build step.
2. `db.js` is an async data layer with two backends behind one interface: local SQLite via `node:sqlite`, or Neon Postgres over its SQL-over-HTTP endpoint using only global `fetch`. It holds users, sessions, forms, submissions and the payments log.
3. `auth.js` hashes passwords with scrypt and manages server-side session tokens in an HttpOnly cookie (sessions live in the database, so they are shared across instances).
4. `views.js` renders every page server-side as HTML strings with inline CSS, including the Paddle upgrade buttons.
5. `paddle.js` holds the Paddle configuration, webhook signature verification (HMAC-SHA256 over the raw body) and the logic that turns subscription events into plan changes.
6. `mailer.js`, `whatsapp.js` and `telegram.js` are the three delivery channels; each has one delivery function and all share the outbox + text formatting from `mailer.js`.
7. `multipart.js` is a small binary-safe `multipart/form-data` parser for file uploads.

## How submissions work

- Public endpoint: `POST /submit/<access_key>`
- Accepts `application/x-www-form-urlencoded`, `application/json`, and
  `multipart/form-data` (for file uploads).
- Returns `{ "success": true }` JSON for fetch/JSON calls, a "Thank you" HTML
  page for plain form posts. The thank-you page shows a small
  "Powered by FormLever" badge for free-plan form owners only.
- Special fields: `_redirect` (send the visitor to a URL after success),
  `_subject` (email subject), `_honey` (honeypot: if filled, the submission is
  silently dropped but the response still looks successful).
- Rate limit: 60 submissions per access key per hour, then HTTP 429
  (in-memory counter; move it to the database or Redis for multi-instance
  deployments).
- Every delivery channel records its own status on the submission, shown as
  pills on the form page: Email, WhatsApp, Telegram, Auto-reply. A channel
  failure is recorded (e.g. `failed: Telegram API 401 ...`) and never blocks
  the submission itself.

### File uploads

- Send files with `multipart/form-data` (add `enctype="multipart/form-data"`
  to the HTML form and an `<input type="file">`).
- Limits: max **5 files** per submission, max **10 MB per file**.
- Executable types are rejected with a clear 400 error: `.exe`, `.sh`,
  `.bat`, `.js`, `.php`, `.html`.
- Files are stored under `data/uploads/<form_id>/` with randomised filenames;
  the original filename is kept in the submission record. Attachments are
  listed under each submission on the form page and can be downloaded **only
  by the logged-in form owner** (anonymous visitors and other users get
  redirected/404).

### Auto-reply

Per form (Delivery settings on the form page): enable auto-reply and edit the
message (a sensible default is provided). When a submission contains a field
named `email` (any capitalisation) and auto-reply is on, that address receives
a "We received your message" email: the custom message plus a short summary
line. Sent through the same mailer/outbox path as owner notifications; the
result is recorded as the submission's auto-reply status.

### CSV export

The form page has a **Download CSV** button (`GET /forms/<id>/export.csv`,
owner only): timestamp, the union of all field names across the form's
submissions, and an attachments column listing original filenames.

## Delivery channels and going live

Until a channel is configured, its messages are appended as JSON lines to
`data/outbox.jsonl` (with a `"channel"` of `email`, `whatsapp` or `telegram`)
and the submission status reads `queued (no ... configured)`. Nothing is ever
faked as sent.

### Email (Resend)

```bash
RESEND_API_KEY=re_xxxxxxxx node server.js
# optional: MAIL_FROM="FormLever <forms@yourdomain.com>"
```

`deliverSubmission()` and `deliverAutoReply()` in `mailer.js` are the only
functions that talk to the provider.

### WhatsApp

Set the recipient number per form (Delivery settings), then configure ONE
provider:

**Option A: Meta WhatsApp Business Cloud API** (direct from Meta, recommended)

1. Create an app at developers.facebook.com, add the WhatsApp product.
2. Register a sender phone number; note its **Phone number ID** (not the number itself).
3. Create a permanent access token (Meta Business settings, system user).
4. Set:

```bash
WHATSAPP_CLOUD_TOKEN=EA...           # permanent access token
WHATSAPP_PHONE_NUMBER_ID=1234567890  # sender phone number ID
```

Note: outside the 24-hour customer service window, WhatsApp requires
pre-approved template messages; plain text sends work within the window.

**Option B: Twilio**

1. Create a Twilio account and enable the WhatsApp sender (sandbox or a
   registered number).
2. Set:

```bash
TWILIO_ACCOUNT_SID=AC...
TWILIO_AUTH_TOKEN=...
TWILIO_WHATSAPP_FROM=+14155238886
```

Delivery lives in `whatsapp.js` (`deliverWhatsApp()`).

### Telegram (about 2 minutes)

1. Message **@BotFather** on Telegram, send `/newbot`, follow the prompts and
   copy the bot token.
2. Start a chat with your new bot (or add it to a group), then open
   `https://api.telegram.org/bot<TOKEN>/getUpdates` to find the `chat.id`.
3. Set the token in the environment and paste the chat ID into the form's
   Delivery settings:

```bash
TELEGRAM_BOT_TOKEN=123456:ABC... node server.js
```

With both set, submissions are really sent via the Bot API and the status
reads `sent via Telegram` (or `failed:` plus the API's error). Delivery lives
in `telegram.js` (`deliverTelegram()`).

## Database backends (SQLite or Neon)

`db.js` exposes one async interface; the backend is chosen by environment:

| Env | Backend |
|---|---|
| `DATABASE_URL` set (a `postgres://` connection string) | **Neon Postgres over HTTP** — the production backend |
| otherwise | Local SQLite file at `<DATA_DIR>/formlever.db` via `node:sqlite` |

Why Neon matters on Vercel: serverless instances each have their own `/tmp`,
so a SQLite file there is per-instance — logins randomly bounced because one
request created a session in instance A and the next request landed on
instance B, which had never seen it. With Neon every instance reads and
writes the same hosted database and the bug disappears. Tables are created
on first boot and the demo account is seeded the same way on both backends.
Uploaded files and the delivery outbox still live on local disk under
`DATA_DIR` (see the Vercel caveat below); only the relational data moves to
Neon.

### Creating the Neon database (no separate sign-up)

The database is created from inside the Vercel dashboard, on Neon's free
tier, so there is no extra account to sign up for:

1. In the Vercel project, open **Storage** → **Create Database** → **Neon**
   (Marketplace) and accept the free plan.
2. Connect it to this project. The integration adds the connection
   environment variables to the project for you — `DATABASE_URL` (the
   pooled `postgres://...-pooler...` string) is the one this app reads. If
   the variables were not added automatically, copy the pooled connection
   string from the Neon console and add it in Vercel as `DATABASE_URL`.
3. Redeploy. On boot the app creates its tables in Neon and seeds the demo
   account.

```bash
DATABASE_URL=postgres://user:password@ep-xxxx-pooler.region.aws.neon.tech/dbname?sslmode=require
```

The client speaks Neon's SQL-over-HTTP endpoint with plain `fetch`:
`POST https://<host>/sql` (host taken from `DATABASE_URL` exactly as
written) with a `Neon-Connection-String` header carrying the full
connection string and a `{"query": ..., "params": [...]}` JSON body, so
there are still **zero npm dependencies**. SQLite-style `?` placeholders
are translated to `$1..$n` inside the Neon backend, and 64-bit ids come
back as numbers, so the rest of the app cannot tell the backends apart.
`NEON_SQL_URL` can override the endpoint URL (used by tests and proxies);
leave it unset in production.

Dialect note: the Postgres schema uses `BIGSERIAL` primary keys where
SQLite uses `INTEGER PRIMARY KEY AUTOINCREMENT`; everything else is
deliberately identical — timestamps stay `TEXT` holding the app's ISO
strings and flags stay `INTEGER` 0/1 — so stored values round-trip exactly
the same on both backends.

## Payments (Paddle)

Pro is sold through **Paddle Billing** (chosen over Whop and Polar: Paddle
works from Pakistan, is merchant-of-record for global tax, and charges
5% + $0.50 with no monthly fee). The integration is environment-gated:

```bash
PADDLE_ENV=sandbox                 # or "production" once approved
PADDLE_CLIENT_TOKEN=test_...       # public client-side token for Paddle.js
PADDLE_PRICE_ID_MONTHLY=pri_...    # Pro monthly price ($10)
PADDLE_PRICE_ID_YEARLY=pri_...     # Pro yearly price ($96)
PADDLE_WEBHOOK_SECRET=pdl_ntfset_...  # signing secret of the webhook destination
PADDLE_API_KEY=...                 # optional; reserved for future API lookups
```

How it works:

- **Checkout:** with the env set, the pricing section and the dashboard load
  Paddle.js from Paddle's CDN and the "Upgrade to Pro" buttons open the
  overlay checkout with the price ID, the logged-in user's email, and
  `customData: { user_id }`. Without the env, the buttons render a disabled
  "Pro checkout is being set up" state — never a fake checkout.
- **Webhook:** register this destination URL in Paddle (Dashboard →
  Developer Tools → Notifications):
  **`https://formlever.vercel.app/webhooks/paddle`**
  Subscribe it to the `subscription.*` events (and `transaction.completed`
  if offered). The endpoint reads the **raw body**, verifies the
  `Paddle-Signature` header (HMAC-SHA256 of `ts:rawBody`, timing-safe
  compare, timestamps older than 5 minutes rejected), then applies the
  event: `subscription.created / activated / updated` with status `active`
  or `trialing` sets the user to **pro**; `subscription.canceled /
  past_due / paused` sets them back to **free**. The Paddle customer and
  subscription IDs and the latest subscription status are stored on the
  user row (the dashboard shows the status to Pro users), and **every**
  event is written to the `payments_log` table. Users are resolved by
  `custom_data.user_id` first, then by stored Paddle customer ID, then by
  customer email. Bad signature → HTTP 401; unknown events → logged, HTTP 200.

### Go-live checklist (accounts and keys a human must create)

1. **Neon:** in the Vercel project, create the database via **Storage →
   Create Database → Neon** (free tier) and connect it to the project so
   `DATABASE_URL` lands in the project's environment variables (see
   "Database backends" above; paste the pooled connection string manually
   if the integration did not add it). Redeploy, then register a test
   account on the live site and confirm it survives (this is the one live
   check the Neon path still needs — locally it is verified against a mock
   of the HTTP API).
2. **Paddle:** create the Paddle account and wait for domain/product
   approval (sandbox works immediately for testing). Create a "FormLever
   Pro" product with two prices — $10/month recurring and $96/year
   recurring — and note their `pri_...` IDs.
3. In Paddle, create the webhook destination
   `https://formlever.vercel.app/webhooks/paddle` for the subscription
   events and copy its signing secret.
4. Set the five `PADDLE_*` variables in Vercel (start with
   `PADDLE_ENV=sandbox` and the sandbox token/IDs/secrets), redeploy, buy a
   test subscription with a Paddle test card, and confirm the account flips
   to Pro and back on cancel. Then switch all values to the production set
   and `PADDLE_ENV=production`.
5. Set `RESEND_API_KEY` (+ a verified `MAIL_FROM`) so submission emails are
   really sent instead of queued to the outbox.

## Plans and limits

Every user has a plan (`free` by default):

| | Free | Pro |
|---|---|---|
| Price | $0 | $10/month or $96/year |
| Submissions | 250 / month | 5,000 / month |
| Email delivery | ✓ | ✓ |
| Dashboard | ✓ | ✓ |
| WhatsApp + Telegram delivery | | ✓ (settings are stored either way) |
| File uploads | stored | stored |
| Auto-reply | ✓ | ✓ |
| "Powered by FormLever" badge | shown | hidden |

Limits are enforced in the submit endpoint across **all** of a user's forms
per calendar month: once the cap is hit, submissions get
`HTTP 429 {"success":false,"error":"Monthly submission limit reached"}` and
are **not** stored. The dashboard shows a plan badge and a
"used / limit submissions this month" counter.

> **plan_note:** Payments are wired to **Paddle** (see "Payments (Paddle)"
> above). Until the Paddle env vars are set, checkout stays in its honest
> "being set up" state and every account simply remains on the Free plan.

To flip the demo user between plans for testing (no UI for this, on purpose;
local SQLite backend with the default data folder only — on Neon, run the
same UPDATE in the Neon console's SQL editor):

```bash
node -e "const {DatabaseSync}=require('node:sqlite');const db=new DatabaseSync('data/formlever.db');db.prepare(\"UPDATE users SET plan='pro' WHERE email='demo@example.com'\").run();"
# change 'pro' back to 'free' to revert
```

For testing the free cap without sending 250 submissions, start the server
with a lower override (default is the real 250):

```bash
FORMLEVER_FREE_LIMIT=3 node server.js
```

## Deploy on Vercel

This copy is adapted for Vercel's free Hobby plan (no card required):

1. Push this folder to a GitHub repository and import it in Vercel
   ("Add New" → "Project" → select the repo).
2. Framework preset: **Other**. Build command: **none** (leave empty).
   Output directory: leave default. No dependencies are installed; the app
   runs on the Node runtime as-is.
3. `vercel.json` rewrites every path to `api/index.js`, which simply
   re-exports the request handler from `app.js`. `server.js` still exists
   and remains the entry point for local runs and Render-style hosting.
4. Set the environment variables in the Vercel project settings:
   `DATABASE_URL` for the permanent database (step 1 of the go-live
   checklist) and the `PADDLE_*` set when payments go live. Without
   `DATABASE_URL` the app falls back to a per-instance `/tmp` SQLite file,
   which loses data and breaks sessions between instances — fine for a
   first preview only.

**Data caveat:** Vercel functions can only write to `/tmp`, so local files
(the delivery outbox and uploaded attachments) live in `/tmp/formlever-data`
(selected automatically when the `VERCEL` environment variable is present,
or set `FORMLEVER_DATA_DIR` explicitly). `/tmp` is per-instance and
ephemeral: uploaded files can disappear on cold starts or instance
recycling. The relational data (accounts, sessions, forms, submissions,
payments) is **not** affected once Neon is configured, because it lives in
the hosted database. Moving uploads to object storage (e.g. Vercel Blob or
S3) is the remaining production hardening step.

## Deploying on free hosting

The app is a single long-running Node process with a local SQLite file, which
fits some free tiers and not others:

- **Render (free Web Service):** works as-is. Add a free persistent disk or
  accept that the free disk is wiped on redeploys; set `PORT` (Render sets it
  automatically) and any provider keys in the dashboard. The `data/` folder
  (SQLite file, outbox, uploads) must live on the persistent disk.
- **Railway / Fly.io free allowances:** also work; attach a volume for
  `data/` so the SQLite file and uploads survive restarts.
- **Vercel / Cloudflare:** these are serverless and have no persistent local
  disk. This copy already runs on Vercel: relational data goes to Neon
  (see "Database backends" above) once its env var is set, and only
  uploads/outbox stay in `/tmp` until they are moved to object storage.
  Cloudflare would need the same treatment.
- Put it behind the platform's HTTPS domain (or a custom domain later) and
  update nothing else; form endpoints use the request's own host.

## What is NOT built yet (v4 list, honest)

- Form builder (visual drag-and-drop form designer).
- Real email by default (queued to the outbox until a Resend key is set; no
  retry/queue or bounce handling yet).
- Uploads in object storage (files still live on local disk / `/tmp`).
- Custom domains and white-label endpoints.
- Plan-based feature gating beyond the submission cap and the badge (the
  WhatsApp/Telegram settings are stored for free users too).
- Password reset, email verification, account deletion self-serve.
- Spam scoring beyond the honeypot, CAPTCHA.
- Admin panel and analytics.
- Rate limiting is per-process memory, so it resets on restart.
Deployment refresh.
Deployment refresh.Deployment refresh.
