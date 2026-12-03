// FormLever request handler (v3). Node.js standard library only (sqlite +
// crypto + fetch; the HTTP server itself lives in server.js / the Vercel
// runtime). This module is the single source of request-handling logic:
// server.js uses it for local / Render-style hosting and api/index.js
// re-exports it for Vercel.
//
// v3 changes: the data layer (db.js) is async with a hosted Turso backend
// option, so all db calls are awaited; Paddle payments are wired in
// (checkout buttons + /webhooks/paddle), env-gated via paddle.js.
const fs = require('node:fs');
const nodePath = require('node:path');
const crypto = require('node:crypto');
const db = require('./db');
const auth = require('./auth');
const views = require('./views');
const paddle = require('./paddle');
const { deliverSubmission, deliverAutoReply, DEFAULT_AUTOREPLY_MESSAGE } = require('./mailer');
const { deliverWhatsApp } = require('./whatsapp');
const { deliverTelegram } = require('./telegram');
const { parseMultipart } = require('./multipart');
const { captchaConfig, captchaIncomplete, verifyCaptcha } = require('./captcha');
const { fireWebhook, fireSheet } = require('./webhooks');

const PORT = process.env.PORT || 3000;
const MAX_BODY = 1024 * 1024; // 1 MB cap for urlencoded/JSON bodies
const MAX_MULTIPART_BODY = 64 * 1024 * 1024; // multipart needs room for files
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB per uploaded file
const MAX_FILES = 5; // files per submission
const BLOCKED_EXTS = new Set(['.exe', '.sh', '.bat', '.js', '.php', '.html']);
const RATE_LIMIT = 60; // submissions per access key...
const RATE_WINDOW_MS = 60 * 60 * 1000; // ...per hour

// Plan limits (submissions per calendar month, across all of a user's forms).
// FORMLEVER_FREE_LIMIT exists so the free cap can be tested without sending
// 250 submissions; it defaults to the real value of 250.
const FREE_LIMIT = (() => {
  const n = parseInt(process.env.FORMLEVER_FREE_LIMIT, 10);
  return Number.isFinite(n) && n > 0 ? n : 250;
})();
const PRO_LIMIT = 5000;
const planLimit = (plan) => (plan === 'pro' ? PRO_LIMIT : FREE_LIMIT);

const UPLOADS_DIR = nodePath.join(db.DATA_DIR, 'uploads');

// Database boot (schema creation + demo seed) is async: with the Turso
// backend it is a series of HTTP calls. The first request waits for it and
// every later request reuses the same promise, so cold starts stay cheap.
let demoForm = null;
const ready = db.init(auth.hashPassword).then((form) => {
  demoForm = form;
  return form;
});
// If boot fails before any request arrives, do not crash the process with an
// unhandled rejection; the first request still surfaces it via `await ready`.
ready.catch(() => {});

// --- tiny helpers -----------------------------------------------------------

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', ...headers });
  res.end(body);
}

function sendJson(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(obj));
}

function redirect(res, location, headers = {}) {
  res.writeHead(303, { Location: location, ...headers });
  res.end();
}

function readBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readTextBody(req) {
  return (await readBody(req, MAX_BODY)).toString('utf8');
}

// Parse a text request body as either JSON or form-urlencoded.
function parseFields(req, raw) {
  const type = req.headers['content-type'] || '';
  if (type.includes('application/json')) {
    const parsed = JSON.parse(raw || '{}');
    const fields = {};
    for (const [k, v] of Object.entries(parsed)) {
      fields[k] = typeof v === 'string' ? v : JSON.stringify(v);
    }
    return fields;
  }
  const fields = {};
  for (const [k, v] of new URLSearchParams(raw)) fields[k] = v;
  return fields;
}

function originOf(req) {
  return `http://${req.headers.host || `localhost:${PORT}`}`;
}

async function requireUser(req, res) {
  const user = await auth.userFromRequest(req);
  if (!user) {
    redirect(res, '/login');
    return null;
  }
  return user;
}

// Team access: 'owner' for the form's owner, otherwise the member's role
// ('viewer' or 'editor') from form_members, or null when the user has no
// access to the form at all. Every form route goes through this.
async function formAccess(user, form) {
  if (!form) return null;
  if (form.user_id === user.id) return 'owner';
  const member = await db.findFormMemberByFormAndUser(form.id, user.id);
  return member ? member.role : null;
}

function csvEscape(value) {
  const s = String(value ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

// --- rate limiting (in-memory, per access key) ------------------------------
const hitsByKey = new Map();
function rateLimited(key) {
  const nowMs = Date.now();
  const hits = (hitsByKey.get(key) || []).filter((t) => nowMs - t < RATE_WINDOW_MS);
  if (hits.length >= RATE_LIMIT) {
    hitsByKey.set(key, hits);
    return true;
  }
  hits.push(nowMs);
  hitsByKey.set(key, hits);
  return false;
}

// --- routes -----------------------------------------------------------------

async function handle(req, res) {
  const url = new URL(req.url, originOf(req));
  const path = url.pathname;
  const method = req.method;

  await ready;

  // --- Paddle webhook (raw body, signature-verified; see paddle.js) ---
  if (method === 'POST' && path === '/webhooks/paddle') {
    if (!paddle.webhookConfigured()) {
      return sendJson(res, 503, { success: false, error: 'Paddle webhook is not configured' });
    }
    const raw = (await readBody(req, MAX_BODY)).toString('utf8');
    if (!paddle.verifyWebhookSignature(raw, req.headers['paddle-signature'])) {
      return sendJson(res, 401, { success: false, error: 'Invalid signature' });
    }
    let event;
    try {
      event = JSON.parse(raw);
    } catch {
      return sendJson(res, 400, { success: false, error: 'Invalid JSON' });
    }
    await paddle.applyWebhookEvent(event);
    return sendJson(res, 200, { success: true });
  }

  // Landing page (renders the live demo form with the demo access key).
  if (method === 'GET' && path === '/') {
    const currentUser = await auth.userFromRequest(req);
    return send(res, 200, views.landingPage({
      demoKey: demoForm.access_key,
      origin: originOf(req),
      user: currentUser,
      paddle: paddle.checkoutForClient(),
    }));
  }

  // --- public pricing + policy pages (linked from the footer) ---
  if (method === 'GET' && path === '/pricing') {
    const currentUser = await auth.userFromRequest(req);
    return send(res, 200, views.pricingPage({
      user: currentUser,
      paddle: paddle.checkoutForClient(),
    }));
  }
  if (method === 'GET' && path === '/features') {
    const currentUser = await auth.userFromRequest(req);
    return send(res, 200, views.featuresPage({ user: currentUser }));
  }
  if (method === 'GET' && path === '/templates') {
    const currentUser = await auth.userFromRequest(req);
    return send(res, 200, views.templatesPage({
      origin: originOf(req),
      user: currentUser,
    }));
  }
  if (method === 'GET' && path === '/docs') {
    const currentUser = await auth.userFromRequest(req);
    return send(res, 200, views.docsPage({ origin: originOf(req), user: currentUser }));
  }
  if (method === 'GET' && path === '/integrations') {
    const currentUser = await auth.userFromRequest(req);
    return send(res, 200, views.integrationsPage({ user: currentUser }));
  }
  const integrationMatch = path.match(/^\/integrations\/(telegram|whatsapp|google-sheets|webhooks)$/);
  if (method === 'GET' && integrationMatch) {
    const currentUser = await auth.userFromRequest(req);
    const html = views.integrationPage({ slug: integrationMatch[1], user: currentUser });
    if (html) return send(res, 200, html);
  }
  if (method === 'GET' && path === '/alternatives') {
    const currentUser = await auth.userFromRequest(req);
    return send(res, 200, views.alternativesPage({ user: currentUser }));
  }
  const alternativeMatch = path.match(/^\/alternatives\/(web3forms|formspree)$/);
  if (method === 'GET' && alternativeMatch) {
    const currentUser = await auth.userFromRequest(req);
    const html = views.alternativePage({ slug: alternativeMatch[1], user: currentUser });
    if (html) return send(res, 200, html);
  }
  if (method === 'GET' && path === '/platforms') {
    const currentUser = await auth.userFromRequest(req);
    return send(res, 200, views.platformsPage({ user: currentUser }));
  }
  const platformMatch = path.match(/^\/platforms\/(wordpress|webflow|static-html)$/);
  if (method === 'GET' && platformMatch) {
    const currentUser = await auth.userFromRequest(req);
    const html = views.platformPage({ slug: platformMatch[1], user: currentUser });
    if (html) return send(res, 200, html);
  }
  if (method === 'GET' && path === '/terms') {
    const currentUser = await auth.userFromRequest(req);
    return send(res, 200, views.termsPage({ user: currentUser }));
  }
  if (method === 'GET' && path === '/privacy') {
    const currentUser = await auth.userFromRequest(req);
    return send(res, 200, views.privacyPage({ user: currentUser }));
  }
  if (method === 'GET' && path === '/refund') {
    const currentUser = await auth.userFromRequest(req);
    return send(res, 200, views.refundPage({ user: currentUser }));
  }

  // --- auth ---
  const registerView = (error) =>
    views.authPage({ title: 'Create your account', action: '/register', submitLabel: 'Sign up free', error, altText: 'Already have an account?', altHref: '/login', altLabel: 'Log in' });
  const loginView = (error) =>
    views.authPage({ title: 'Welcome back', action: '/login', submitLabel: 'Log in', error, altText: 'New to FormLever?', altHref: '/register', altLabel: 'Create an account' });

  if (method === 'GET' && path === '/register') {
    return send(res, 200, registerView());
  }
  if (method === 'POST' && path === '/register') {
    const fields = parseFields(req, await readTextBody(req));
    const email = (fields.email || '').trim().toLowerCase();
    const password = fields.password || '';
    if (!email.includes('@') || password.length < 8) {
      return send(res, 400, registerView('Enter a valid email and a password of at least 8 characters.'));
    }
    if (await db.findUserByEmail(email)) {
      return send(res, 400, registerView('That email is already registered. Try logging in instead.'));
    }
    const userId = await db.insertUser(email, auth.hashPassword(password), db.now());
    // Activate any pending team invites sent to this email before signup.
    await db.activateInvites(userId, email);
    const token = await auth.createSession(userId);
    return redirect(res, '/dashboard', { 'Set-Cookie': auth.sessionCookie(token) });
  }
  if (method === 'GET' && path === '/login') {
    return send(res, 200, loginView());
  }
  if (method === 'POST' && path === '/login') {
    const fields = parseFields(req, await readTextBody(req));
    const email = (fields.email || '').trim().toLowerCase();
    const user = await db.findUserByEmail(email);
    if (!user || !auth.verifyPassword(fields.password || '', user.password_hash)) {
      return send(res, 401, loginView('Email or password is incorrect. Please try again.'));
    }
    await db.activateInvites(user.id, email);
    const token = await auth.createSession(user.id);
    return redirect(res, '/dashboard', { 'Set-Cookie': auth.sessionCookie(token) });
  }
  if (method === 'POST' && path === '/logout') {
    const cookie = req.headers.cookie || '';
    const match = cookie.match(/(?:^|;\s*)sid=([a-f0-9]{64})/);
    if (match) await db.deleteSession(match[1]);
    return redirect(res, '/', { 'Set-Cookie': auth.clearSessionCookie() });
  }

  // --- dashboard ---
  if (method === 'GET' && path === '/dashboard') {
    const user = await requireUser(req, res);
    if (!user) return;
    const formRows = await db.listFormsByUser(user.id);
    const forms = await Promise.all(
      formRows.map(async (f) => ({
        ...f,
        submission_count: await db.countSubmissionsForForm(f.id),
      }))
    );
    const sharedRows = await db.listSharedFormsByUser(user.id);
    const sharedForms = await Promise.all(
      sharedRows.map(async (f) => ({
        ...f,
        submission_count: await db.countSubmissionsForForm(f.id),
      }))
    );
    const plan = user.plan === 'pro' ? 'pro' : 'free';
    const planInfo = {
      plan,
      limit: planLimit(plan),
      used: await db.countSubmissionsForUserThisMonth(user.id),
      subscriptionStatus: user.paddle_subscription_status || null,
    };
    const flash = url.searchParams.get('deleted') ? 'Form deleted. Its submissions were removed too.' : null;
    return send(res, 200, views.dashboardPage({
      user, forms, sharedForms, origin: originOf(req), flash, planInfo,
      paddle: paddle.checkoutForClient(),
    }));
  }
  if (method === 'POST' && path === '/forms') {
    const user = await requireUser(req, res);
    if (!user) return;
    const fields = parseFields(req, await readTextBody(req));
    const name = (fields.name || '').trim();
    const destEmail = (fields.dest_email || '').trim().toLowerCase();
    if (!name || !destEmail.includes('@')) {
      return send(res, 400, views.messagePage({ title: 'Missing details', message: 'Give the form a name and a valid destination email.', user }));
    }
    const formId = await db.insertForm(user.id, name, destEmail, db.newAccessKey(), db.now());
    return redirect(res, `/forms/${formId}?created=1`);
  }

  const formPageMatch = path.match(/^\/forms\/(\d+)$/);
  if (method === 'GET' && formPageMatch) {
    const user = await requireUser(req, res);
    if (!user) return;
    const form = await db.findFormById(Number(formPageMatch[1]));
    const role = await formAccess(user, form);
    if (!form || !role) {
      return send(res, 404, views.messagePage({ title: 'Not found', message: 'That form does not exist.', user }));
    }
    const submissions = await db.listSubmissionsByForm(form.id);
    const owner = await db.findUserById(form.user_id);
    const ownerPlan = owner && owner.plan === 'pro' ? 'pro' : 'free';
    const flash = url.searchParams.get('created')
      ? 'Your form is live. Paste the snippet below into your website and submissions will start arriving here.'
      : null;
    const settingsFlash = url.searchParams.get('settings') ? 'Delivery settings saved.' : null;
    const teamFlash = url.searchParams.get('team') === 'invited'
      ? 'Invite saved. The form will show in their dashboard.'
      : url.searchParams.get('team') === 'removed'
        ? 'Member removed.'
        : null;
    return send(res, 200, views.formPage({
      user, form, submissions, origin: originOf(req), flash, settingsFlash,
      defaultAutoreply: DEFAULT_AUTOREPLY_MESSAGE,
      role,
      members: await db.listFormMembers(form.id),
      webhookLogs: await db.listWebhookLogs(form.id, 5),
      ownerPlan,
      whsec: url.searchParams.get('whsec') || null,
      integrationsFlash: Boolean(url.searchParams.get('integrations')),
      teamFlash,
      captcha: captchaConfig(form),
      captchaOff: captchaIncomplete(form),
    }));
  }

  const formSettingsMatch = path.match(/^\/forms\/(\d+)\/settings$/);
  if (method === 'POST' && formSettingsMatch) {
    const user = await requireUser(req, res);
    if (!user) return;
    const form = await db.findFormById(Number(formSettingsMatch[1]));
    const role = await formAccess(user, form);
    if (!form || !role) {
      return send(res, 404, views.messagePage({ title: 'Not found', message: 'That form does not exist.', user }));
    }
    if (role === 'viewer') {
      return send(res, 403, views.messagePage({ title: 'Read only', message: 'Viewers cannot change form settings.', user }));
    }
    const fields = parseFields(req, await readTextBody(req));
    const destEmail = (fields.dest_email || '').trim().toLowerCase();
    if (!destEmail.includes('@')) {
      return send(res, 400, views.messagePage({ title: 'Missing details', message: 'A valid destination email is required.', user }));
    }
    await db.updateFormSettings(
      destEmail,
      (fields.whatsapp_number || '').trim() || null,
      (fields.telegram_chat_id || '').trim() || null,
      fields.autoreply_enabled ? 1 : 0,
      (fields.autoreply_message || '').trim() || null,
      form.id
    );
    return redirect(res, `/forms/${form.id}?settings=1`);
  }

  // Integrations: webhook URL + signing secret, CAPTCHA keys, Sheets URL.
  const integrationsMatch = path.match(/^\/forms\/(\d+)\/integrations$/);
  if (method === 'POST' && integrationsMatch) {
    const user = await requireUser(req, res);
    if (!user) return;
    const form = await db.findFormById(Number(integrationsMatch[1]));
    const role = await formAccess(user, form);
    if (!form || !role) {
      return send(res, 404, views.messagePage({ title: 'Not found', message: 'That form does not exist.', user }));
    }
    if (role === 'viewer') {
      return send(res, 403, views.messagePage({ title: 'Read only', message: 'Viewers cannot change form settings.', user }));
    }
    const fields = parseFields(req, await readTextBody(req));
    const webhookUrl = (fields.webhook_url || '').trim() || null;
    if (webhookUrl && !/^https?:\/\//i.test(webhookUrl)) {
      return send(res, 400, views.messagePage({ title: 'Invalid webhook URL', message: 'The webhook URL must start with http:// or https://.', user }));
    }
    const sheetsUrl = (fields.sheets_url || '').trim() || null;
    if (sheetsUrl && !/^https?:\/\//i.test(sheetsUrl)) {
      return send(res, 400, views.messagePage({ title: 'Invalid Sheets URL', message: 'The Google Sheets Web App URL must start with http:// or https://.', user }));
    }
    // CAPTCHA is a Pro feature in this build: only a Pro form owner can
    // change its settings. For a free owner the submitted captcha fields
    // are ignored and the stored ones kept, mirroring the read-only fields
    // the settings page shows them.
    const owner = await db.findUserById(form.user_id);
    const ownerIsPro = owner && owner.plan === 'pro';
    const provider = ownerIsPro
      ? (['turnstile', 'recaptcha'].includes(fields.captcha_provider)
          ? fields.captcha_provider
          : null)
      : form.captcha_provider || null;
    await db.updateFormIntegrations(
      webhookUrl,
      provider,
      ownerIsPro ? ((fields.captcha_site_key || '').trim() || null) : form.captcha_site_key || null,
      ownerIsPro ? ((fields.captcha_secret_key || '').trim() || null) : form.captcha_secret_key || null,
      sheetsUrl,
      form.id
    );
    // First time a webhook URL is saved, generate the signing secret and
    // show it exactly once (via the whsec flash on the form page).
    if (webhookUrl && !form.webhook_secret) {
      const secret = `whsec_${crypto.randomBytes(24).toString('hex')}`;
      await db.updateWebhookSecret(secret, form.id);
      return redirect(res, `/forms/${form.id}?integrations=1&whsec=${secret}`);
    }
    return redirect(res, `/forms/${form.id}?integrations=1`);
  }

  const regenMatch = path.match(/^\/forms\/(\d+)\/webhook\/regen$/);
  if (method === 'POST' && regenMatch) {
    const user = await requireUser(req, res);
    if (!user) return;
    const form = await db.findFormById(Number(regenMatch[1]));
    const role = await formAccess(user, form);
    if (!form || !role) {
      return send(res, 404, views.messagePage({ title: 'Not found', message: 'That form does not exist.', user }));
    }
    if (role === 'viewer') {
      return send(res, 403, views.messagePage({ title: 'Read only', message: 'Viewers cannot change form settings.', user }));
    }
    const secret = `whsec_${crypto.randomBytes(24).toString('hex')}`;
    await db.updateWebhookSecret(secret, form.id);
    return redirect(res, `/forms/${form.id}?integrations=1&whsec=${secret}`);
  }

  // Team: the owner invites by email and removes members. Members can never
  // invite, remove, or delete (those routes all check for ownership).
  const inviteMatch = path.match(/^\/forms\/(\d+)\/members$/);
  if (method === 'POST' && inviteMatch) {
    const user = await requireUser(req, res);
    if (!user) return;
    const form = await db.findFormById(Number(inviteMatch[1]));
    if (!form || form.user_id !== user.id) {
      return send(res, 404, views.messagePage({ title: 'Not found', message: 'That form does not exist.', user }));
    }
    const fields = parseFields(req, await readTextBody(req));
    const email = (fields.email || '').trim().toLowerCase();
    const role = fields.role === 'editor' ? 'editor' : 'viewer';
    if (!email.includes('@')) {
      return send(res, 400, views.messagePage({ title: 'Missing details', message: 'Enter a valid email address to invite.', user }));
    }
    if (email === user.email) {
      return send(res, 400, views.messagePage({ title: 'That is you', message: 'You already own this form; no invite needed.', user }));
    }
    const existing = await db.findFormMemberByFormAndEmail(form.id, email);
    if (existing) {
      await db.updateFormMemberRole(role, existing.id, form.id);
    } else {
      const invitedUser = await db.findUserByEmail(email);
      await db.insertFormMember(form.id, email, invitedUser ? invitedUser.id : null, role, db.now());
    }
    return redirect(res, `/forms/${form.id}?team=invited`);
  }

  const removeMemberMatch = path.match(/^\/forms\/(\d+)\/members\/(\d+)\/remove$/);
  if (method === 'POST' && removeMemberMatch) {
    const user = await requireUser(req, res);
    if (!user) return;
    const form = await db.findFormById(Number(removeMemberMatch[1]));
    if (!form || form.user_id !== user.id) {
      return send(res, 404, views.messagePage({ title: 'Not found', message: 'That form does not exist.', user }));
    }
    await db.deleteFormMember(Number(removeMemberMatch[2]), form.id);
    return redirect(res, `/forms/${form.id}?team=removed`);
  }

  const exportMatch = path.match(/^\/forms\/(\d+)\/export\.csv$/);
  if (method === 'GET' && exportMatch) {
    const user = await requireUser(req, res);
    if (!user) return;
    const form = await db.findFormById(Number(exportMatch[1]));
    if (!form || !(await formAccess(user, form))) {
      return send(res, 404, views.messagePage({ title: 'Not found', message: 'That form does not exist.', user }));
    }
    // Chronological order reads best in a spreadsheet.
    const submissions = (await db.listSubmissionsByForm(form.id)).slice().reverse();
    const fieldNames = [];
    const parsed = submissions.map((s) => {
      const fields = JSON.parse(s.fields_json);
      for (const k of Object.keys(fields)) {
        if (!fieldNames.includes(k)) fieldNames.push(k);
      }
      let attachments = [];
      try {
        attachments = JSON.parse(s.attachments_json || '[]');
      } catch {}
      return { s, fields, attachments };
    });
    const header = ['timestamp', ...fieldNames, 'attachments'];
    const lines = [header.map(csvEscape).join(',')];
    for (const { s, fields, attachments } of parsed) {
      const row = [
        s.created_at,
        ...fieldNames.map((k) => fields[k] ?? ''),
        attachments.map((a) => a.original_name).join('; '),
      ];
      lines.push(row.map(csvEscape).join(','));
    }
    const filename = `${form.name.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'form'}-submissions.csv`;
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
    });
    return res.end(lines.join('\r\n') + '\r\n');
  }

  // Attachment download: only the form's owner or a team member can fetch a
  // file, and only if that stored file is recorded on one of the form's
  // submissions.
  const fileMatch = path.match(/^\/forms\/(\d+)\/files\/([a-f0-9]{32}(?:\.[a-z0-9]{1,10})?)$/);
  if (method === 'GET' && fileMatch) {
    const user = await requireUser(req, res);
    if (!user) return;
    const form = await db.findFormById(Number(fileMatch[1]));
    if (!form || !(await formAccess(user, form))) {
      return send(res, 404, views.messagePage({ title: 'Not found', message: 'That file does not exist.', user }));
    }
    const storedName = fileMatch[2];
    let record = null;
    for (const s of await db.listSubmissionsByForm(form.id)) {
      let attachments = [];
      try {
        attachments = JSON.parse(s.attachments_json || '[]');
      } catch {}
      record = attachments.find((a) => a.stored_name === storedName) || record;
      if (record) break;
    }
    const filePath = nodePath.join(UPLOADS_DIR, String(form.id), storedName);
    if (!record || !fs.existsSync(filePath)) {
      return send(res, 404, views.messagePage({ title: 'Not found', message: 'That file does not exist.', user }));
    }
    const safeName = String(record.original_name).replace(/["\r\n]/g, '_');
    res.writeHead(200, {
      'Content-Type': record.content_type || 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${safeName}"`,
      'Content-Length': fs.statSync(filePath).size,
    });
    return fs.createReadStream(filePath).pipe(res);
  }

  const formDeleteMatch = path.match(/^\/forms\/(\d+)\/delete$/);
  if (method === 'POST' && formDeleteMatch) {
    const user = await requireUser(req, res);
    if (!user) return;
    const formId = Number(formDeleteMatch[1]);
    const form = await db.findFormById(formId);
    // Only the owner can delete a form (members cannot, even editors).
    if (!form || form.user_id !== user.id) {
      return send(res, 404, views.messagePage({ title: 'Not found', message: 'That form does not exist.', user }));
    }
    await db.deleteSubmissionsByForm(formId);
    await db.deleteFormMembersByForm(formId);
    await db.deleteWebhookLogsByForm(formId);
    await db.deleteForm(formId, user.id);
    fs.rmSync(nodePath.join(UPLOADS_DIR, String(formId)), { recursive: true, force: true });
    return redirect(res, '/dashboard?deleted=1');
  }

  const subDeleteMatch = path.match(/^\/submissions\/(\d+)\/delete$/);
  if (method === 'POST' && subDeleteMatch) {
    const user = await requireUser(req, res);
    if (!user) return;
    await db.deleteSubmission(Number(subDeleteMatch[1]), user.id);
    return redirect(res, req.headers.referer || '/dashboard');
  }

  // --- public submission endpoint ---
  const submitMatch = path.match(/^\/submit\/([a-f0-9]{32})$/);
  if (method === 'POST' && submitMatch) {
    const key = submitMatch[1];
    const form = await db.findFormByKey(key);
    if (!form) return sendJson(res, 404, { success: false, error: 'Unknown access key' });
    if (rateLimited(key)) {
      return sendJson(res, 429, { success: false, error: 'Rate limit exceeded: max 60 submissions per hour for this form.' });
    }

    const contentType = req.headers['content-type'] || '';
    const isMultipart = contentType.includes('multipart/form-data');
    let fields = {};
    let files = [];
    try {
      const raw = await readBody(req, isMultipart ? MAX_MULTIPART_BODY : MAX_BODY);
      if (isMultipart) {
        const parsed = parseMultipart(raw, contentType);
        fields = parsed.fields;
        files = parsed.files;
      } else {
        fields = parseFields(req, raw.toString('utf8'));
      }
    } catch {
      return sendJson(res, 400, { success: false, error: 'Could not parse submission body.' });
    }

    // Upload validation: count, per-file size, and blocked executable types.
    if (files.length > MAX_FILES) {
      return sendJson(res, 400, { success: false, error: `Too many files: max ${MAX_FILES} per submission.` });
    }
    for (const f of files) {
      const ext = nodePath.extname(f.filename).toLowerCase();
      if (BLOCKED_EXTS.has(ext)) {
        return sendJson(res, 400, { success: false, error: `File type not allowed: ${ext} (${f.filename})` });
      }
      if (f.data.length > MAX_FILE_BYTES) {
        return sendJson(res, 400, { success: false, error: `File too large: ${f.filename} (max 10 MB per file).` });
      }
    }

    const wantsJson =
      contentType.includes('application/json') ||
      (req.headers.accept || '').includes('application/json');

    const owner = await db.findUserById(form.user_id);
    const ownerPlan = owner && owner.plan === 'pro' ? 'pro' : 'free';

    const succeed = () => {
      if (fields._redirect) return redirect(res, fields._redirect);
      if (wantsJson) return sendJson(res, 200, { success: true });
      // The "Powered by FormLever" badge shows only for free-plan owners.
      return send(res, 200, views.thankYouPage({ poweredBy: ownerPlan !== 'pro' }));
    };

    // Honeypot: a filled _honey means a bot. Silently drop, fake success.
    if (fields._honey) return succeed();

    // CAPTCHA (Pro forms only in this build): when the form has a provider
    // and both keys configured, verify the token with the provider and
    // reject failures outright. A form with a provider chosen but keys
    // missing counts as disabled (see captcha.js), so it never reaches
    // this check, and free-plan owners never have verification enforced.
    if (ownerPlan === 'pro') {
      const captcha = await verifyCaptcha({ form, fields });
      if (!captcha.ok) {
        return sendJson(res, 403, { success: false, error: captcha.error || 'Captcha verification failed' });
      }
    }

    // Monthly plan limit, counted across all of the owner's forms. Over the
    // limit the submission is rejected and NOT stored.
    const usedThisMonth = await db.countSubmissionsForUserThisMonth(form.user_id);
    if (usedThisMonth >= planLimit(ownerPlan)) {
      return sendJson(res, 429, { success: false, error: 'Monthly submission limit reached' });
    }

    const subject = fields._subject || null;
    const storedFields = {};
    for (const [k, v] of Object.entries(fields)) {
      // Skip control fields and CAPTCHA tokens; neither is submission data.
      if (k.startsWith('_')) continue;
      if (k === 'cf-turnstile-response' || k === 'g-recaptcha-response') continue;
      storedFields[k] = v;
    }

    // Email notification to the form owner (v1 behaviour: a provider error
    // surfaces as a 500 and nothing is stored).
    const deliveryStatus = await deliverSubmission({ form, fields: storedFields, subject });

    // Store uploaded files under data/uploads/<form_id>/ with randomised
    // names; the original name lives only in the submission record.
    const attachments = [];
    if (files.length) {
      const dir = nodePath.join(UPLOADS_DIR, String(form.id));
      fs.mkdirSync(dir, { recursive: true });
      for (const f of files) {
        const ext = nodePath.extname(f.filename).toLowerCase();
        const safeExt = /^\.[a-z0-9]{1,10}$/.test(ext) ? ext : '';
        const storedName = crypto.randomBytes(16).toString('hex') + safeExt;
        fs.writeFileSync(nodePath.join(dir, storedName), f.data);
        attachments.push({
          field: f.fieldName,
          original_name: f.filename,
          stored_name: storedName,
          size: f.data.length,
          content_type: f.contentType,
        });
      }
    }

    // WhatsApp + Telegram notifications (each records its own status; a
    // provider failure is recorded on the submission, never fatal).
    let whatsappStatus = null;
    if (form.whatsapp_number) {
      whatsappStatus = await deliverWhatsApp({ form, fields: storedFields, subject });
    }
    let telegramStatus = null;
    if (form.telegram_chat_id) {
      telegramStatus = await deliverTelegram({ form, fields: storedFields, subject });
    }

    // Auto-reply to the submitter, if enabled and they gave an email field.
    let autoreplyStatus = null;
    if (form.autoreply_enabled) {
      const emailKey = Object.keys(storedFields).find((k) => k.toLowerCase() === 'email');
      const to = emailKey ? String(storedFields[emailKey]).trim() : '';
      if (to && to.includes('@')) {
        try {
          autoreplyStatus = await deliverAutoReply({ form, fields: storedFields, to });
        } catch (err) {
          autoreplyStatus = `failed: ${err.message}`;
        }
      } else {
        autoreplyStatus = 'skipped (no email field in submission)';
      }
    }

    const submittedAt = db.now();
    const submissionId = await db.insertSubmission(
      form.id,
      JSON.stringify(storedFields),
      subject,
      deliveryStatus,
      attachments.length ? JSON.stringify(attachments) : null,
      autoreplyStatus,
      whatsappStatus,
      telegramStatus,
      submittedAt
    );

    // Pro integrations: webhook + Google Sheets. Fire-and-forget; each
    // attempt is logged in webhook_logs and shown on the form page.
    if (ownerPlan === 'pro') {
      fireWebhook({ form, submissionId, fields: storedFields, submittedAt });
      fireSheet({ form, submissionId, fields: storedFields, submittedAt });
    }
    return succeed();
  }

  return send(res, 404, views.messagePage({ title: 'Not found', message: 'That page does not exist.' }));
}

// Public entry point shared by server.js and api/index.js. Wraps the route
// handler with the same top-level error handling the original server used.
function handleRequest(req, res) {
  handle(req, res).catch((err) => {
    console.error(err);
    if (!res.headersSent) sendJson(res, 500, { success: false, error: 'Internal server error' });
  });
}

module.exports = { handleRequest };
