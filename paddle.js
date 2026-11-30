// Paddle Billing payments: configuration, webhook signature verification,
// and applying subscription events to user plans.
//
// Everything is environment-gated. Until the operator creates a Paddle
// account, a Pro product with monthly/yearly prices, and a webhook
// destination, the relevant env vars are simply absent and the app behaves
// honestly: upgrade buttons render a "Pro checkout is being set up" state
// and the webhook endpoint answers 503. Nothing is ever faked.
//
// Env:
//   PADDLE_API_KEY            server-side API key (optional; reserved for
//                             future API lookups, not needed by the webhook)
//   PADDLE_PRICE_ID_MONTHLY   price id for Pro monthly ($10), e.g. pri_...
//   PADDLE_PRICE_ID_YEARLY    price id for Pro yearly ($96), e.g. pri_...
//   PADDLE_CLIENT_TOKEN       public client-side token for Paddle.js
//   PADDLE_WEBHOOK_SECRET     signing secret of the webhook destination
//   PADDLE_ENV                "sandbox" (default) or "production"
const crypto = require('node:crypto');
const db = require('./db');

const config = {
  apiKey: process.env.PADDLE_API_KEY || '',
  priceMonthly: process.env.PADDLE_PRICE_ID_MONTHLY || '',
  priceYearly: process.env.PADDLE_PRICE_ID_YEARLY || '',
  clientToken: process.env.PADDLE_CLIENT_TOKEN || '',
  webhookSecret: process.env.PADDLE_WEBHOOK_SECRET || '',
  env: process.env.PADDLE_ENV === 'production' ? 'production' : 'sandbox',
};

// Checkout can only open when the browser has a client token and at least
// one price to sell.
function checkoutConfigured() {
  return Boolean(config.clientToken && (config.priceMonthly || config.priceYearly));
}

function webhookConfigured() {
  return Boolean(config.webhookSecret);
}

// Data the views need to render upgrade buttons. Returns null when checkout
// is not configured, so templates render the "being set up" state instead.
function checkoutForClient() {
  if (!checkoutConfigured()) return null;
  return {
    clientToken: config.clientToken,
    env: config.env,
    priceMonthly: config.priceMonthly || null,
    priceYearly: config.priceYearly || null,
  };
}

// --- webhook signature verification ----------------------------------------
// Paddle-Signature header: "ts=<unix seconds>;h1=<hex hmac-sha256>".
// The signed payload is `${ts}:${rawBody}` and the key is the destination's
// signing secret. Verification must run over the exact raw request body.
const MAX_SIGNATURE_AGE_SECONDS = 5 * 60;

function verifyWebhookSignature(rawBody, signatureHeader, secret = config.webhookSecret) {
  if (!secret || !signatureHeader) return false;
  let ts = null;
  let h1 = null;
  for (const part of String(signatureHeader).split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (key === 'ts') ts = value;
    if (key === 'h1') h1 = value;
  }
  if (!ts || !h1) return false;
  const tsNum = Number(ts);
  if (!Number.isFinite(tsNum)) return false;
  if (Math.abs(Date.now() / 1000 - tsNum) > MAX_SIGNATURE_AGE_SECONDS) return false;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${ts}:${rawBody}`)
    .digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const givenBuf = Buffer.from(h1, 'utf8');
  if (expectedBuf.length !== givenBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, givenBuf);
}

// --- applying events ---------------------------------------------------------
// Subscription statuses that mean the customer is entitled to Pro.
const PRO_STATUSES = new Set(['active', 'trialing']);
// Event types that end entitlement immediately in this app.
const FREE_EVENTS = new Set([
  'subscription.canceled',
  'subscription.past_due',
  'subscription.paused',
]);

function eventData(event) {
  return (event && event.data) || {};
}

function customUserId(data) {
  const raw = data.custom_data && (data.custom_data.user_id ?? data.custom_data.userId);
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function eventEmail(data) {
  if (typeof data.customer_email === 'string') return data.customer_email.toLowerCase();
  if (data.customer && typeof data.customer.email === 'string') {
    return data.customer.email.toLowerCase();
  }
  // customer.* events carry the email directly on the customer object.
  if (typeof data.email === 'string') return data.email.toLowerCase();
  return null;
}

// Resolve which FormLever user a Paddle event belongs to:
// customData.user_id (set at checkout) first, then the stored
// paddle_customer_id, then the customer email if the payload carries one.
async function resolveUser(data) {
  const byCustom = customUserId(data);
  if (byCustom) {
    const user = await db.findUserById(byCustom);
    if (user) return user;
  }
  if (data.customer_id) {
    const user = await db.findUserByPaddleCustomerId(data.customer_id);
    if (user) return user;
  }
  const email = eventEmail(data);
  if (email) {
    const user = await db.findUserByEmail(email);
    if (user) return user;
  }
  return null;
}

// Apply one verified webhook event. Every event is written to the payments
// log, including ones we cannot resolve or do not act on. Returns a small
// summary object for logging/tests.
async function applyWebhookEvent(event) {
  const type = (event && event.event_type) || 'unknown';
  const data = eventData(event);
  // On subscription.* events data.id IS the subscription; on customer.*
  // events data.id IS the customer. Other events carry explicit id fields.
  const customerId =
    data.customer_id || (type.startsWith('customer.') ? data.id : null) || null;
  const subscriptionId =
    data.subscription_id || (type.startsWith('subscription.') ? data.id : null) || null;
  const status = data.status || null;

  const user = await resolveUser(data);
  let action = 'logged';

  const linkPaddle = {
    customerId: customerId || undefined,
    subscriptionId: subscriptionId || undefined,
    subscriptionStatus: status || undefined,
  };

  if (type.startsWith('subscription.') && FREE_EVENTS.has(type)) {
    if (user) {
      await db.updateUserPlan(user.id, 'free', linkPaddle);
      action = 'plan->free';
    }
  } else if (type.startsWith('subscription.')) {
    // created / activated / updated / resumed / trialing, etc: entitlement
    // follows the subscription's own status field.
    if (user && status && PRO_STATUSES.has(status)) {
      await db.updateUserPlan(user.id, 'pro', linkPaddle);
      action = 'plan->pro';
    } else if (user && status) {
      // A subscription event with a non-entitled status (e.g. updated to
      // past_due arrives as subscription.updated too): drop to free.
      await db.updateUserPlan(user.id, 'free', linkPaddle);
      action = 'plan->free';
    } else if (user) {
      // No status to judge by: at least remember the Paddle linkage.
      await db.updateUserPlan(user.id, user.plan, linkPaddle);
      action = 'linked';
    }
  } else if (type.startsWith('transaction.') && user) {
    // Transactions carry the checkout's custom_data and ids; remembering
    // the linkage here lets later subscription events resolve by customer.
    await db.updateUserPlan(user.id, user.plan, {
      customerId: customerId || undefined,
      subscriptionId: subscriptionId || undefined,
    });
    action = 'linked';
  }

  await db.insertPaymentLog({
    userId: user ? user.id : null,
    eventType: type,
    paddleCustomerId: customerId,
    paddleSubscriptionId: subscriptionId,
    status,
    payloadJson: JSON.stringify(event).slice(0, 20000),
    createdAt: db.now(),
  });

  return { type, userId: user ? user.id : null, action };
}

module.exports = {
  config,
  checkoutConfigured,
  webhookConfigured,
  checkoutForClient,
  verifyWebhookSignature,
  applyWebhookEvent,
};
