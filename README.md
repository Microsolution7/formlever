# FormLever (v2)

A form-backend SaaS in the style of Web3Forms. A developer signs up, creates a
form, and gets an access key plus one line of HTML. When a visitor submits the
form on the developer's website, the submission is stored, shown in a
dashboard, exported to CSV, and delivered to the developer over email,
WhatsApp and Telegram (deliveries are queued to an outbox file until real
provider keys are configured, see below). Submitters can get an automatic
reply, and forms can accept file uploads. "FormLever" is a placeholder name;
rename it freely.

## Run it locally

Requirements: Node.js 22 or newer (uses the built-in `node:sqlite`, so there
are **zero npm dependencies** and nothing to install).

```bash
cd ~/workspace/form-tool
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

## Architecture (6 lines)

1. `server.js` is a small `node:http` server with hand-rolled routing; no framework, no build step.
2. `src/db.js` holds all SQLite access (users, sessions, forms, submissions) in `data/formlever.db`.
3. `src/auth.js` hashes passwords with scrypt and manages server-side session tokens in an HttpOnly cookie.
4. `src/views.js` renders every page server-side as HTML strings with inline CSS.
5. `src/mailer.js`, `src/whatsapp.js` and `src/telegram.js` are the three delivery channels; each has one delivery function and all share the outbox + text formatting from `mailer.js`.
6. `src/multipart.js` is a small binary-safe `multipart/form-data` parser for file uploads.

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

`deliverSubmission()` and `deliverAutoReply()` in `src/mailer.js` are the only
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

Delivery lives in `src/whatsapp.js` (`deliverWhatsApp()`).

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
in `src/telegram.js` (`deliverTelegram()`).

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

> **plan_note:** Payments are NOT built. At deploy time, take subscriptions
> with **Paddle** or **Polar** (both work from Pakistan, unlike Stripe) and
> flip `users.plan` from their webhook when a subscription starts or lapses.

To flip the demo user between plans for testing (no UI for this, on purpose):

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

**Data caveat:** Vercel functions can only write to `/tmp`, so on Vercel the
SQLite database, outbox and uploads live in `/tmp/formlever-data` (selected
automatically when the `VERCEL` environment variable is present, or set
`FORMLEVER_DATA_DIR` explicitly). `/tmp` is per-instance and ephemeral:
**data can reset on cold starts, redeploys or instance recycling** on the
free plan. That is acceptable for a demo or early preview; the production
fix is a hosted database (see the Vercel note under "Deploying on free
hosting" below).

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
  disk. This copy already runs on Vercel using `/tmp` for data (see
  "Deploy on Vercel" above), which is fine for previews but not durable; for
  production on serverless, swap `db.js` to a free
  hosted database (e.g. Turso/libSQL, which speaks the SQLite dialect, or a
  free Postgres such as Neon/Supabase), move uploads to object storage, and
  keep the rest of the app unchanged.
- Put it behind the platform's HTTPS domain (or a custom domain later) and
  update nothing else; form endpoints use the request's own host.

## What is NOT built yet (v3 list, honest)

- Payments / subscriptions (pricing page is display-only; use Paddle or
  Polar at deploy time, see plan_note above).
- Form builder (visual drag-and-drop form designer).
- Real email by default (queued to the outbox until a Resend key is set; no
  retry/queue or bounce handling yet).
- Custom domains and white-label endpoints.
- Plan-based feature gating beyond the submission cap and the badge (the
  WhatsApp/Telegram settings are stored for free users too; gate them when
  payments land).
- Password reset, email verification, account deletion self-serve.
- Spam scoring beyond the honeypot, CAPTCHA.
- Admin panel and analytics.
- Rate limiting is per-process memory, so it resets on restart.
