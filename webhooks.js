// Outbound integrations fired on each new submission (Pro plans only; the
// caller checks the form owner's plan before calling):
//
// - Webhooks: POST the submission as JSON to the form's webhook URL, with an
//   X-FormLever-Signature header holding the hex HMAC-SHA256 of the raw body,
//   signed with the form's signing secret.
// - Google Sheets: POST the same JSON payload to the form's Apps Script Web
//   App URL; the script the user pastes (shown in the form settings) appends
//   it as a row. No OAuth, no Google API keys.
//
// Both are fire-and-forget: the submission response never waits on them.
// Every attempt is logged in webhook_logs (kind 'webhook' or 'sheets') with
// the HTTP status code, or the error when the request itself failed, and the
// last few attempts are shown on the form settings page.
const crypto = require('node:crypto');
const db = require('./db');

const TIMEOUT_MS = 5000;

// The payload shape is shared by webhooks and Sheets.
function submissionPayload({ form, submissionId, fields, submittedAt }) {
  return {
    form_id: form.id,
    form_name: form.name,
    submission_id: submissionId,
    submitted_at: submittedAt,
    data: fields,
  };
}

async function logAttempt(form, kind, url, status) {
  try {
    await db.insertWebhookLog(form.id, kind, url, status, db.now());
  } catch (err) {
    console.error('integration log failed:', err.message);
  }
}

async function postJson(url, body, extraHeaders = {}) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...extraHeaders },
    body,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  // Drain the body so the connection is released; the content is not used.
  await res.text().catch(() => '');
  return res.status;
}

// Fire the form's webhook, if one is configured. Never throws.
function fireWebhook({ form, submissionId, fields, submittedAt }) {
  if (!form.webhook_url) return;
  const body = JSON.stringify(submissionPayload({ form, submissionId, fields, submittedAt }));
  const signature = crypto
    .createHmac('sha256', form.webhook_secret || '')
    .update(body)
    .digest('hex');
  (async () => {
    let status;
    try {
      status = String(await postJson(form.webhook_url, body, { 'X-FormLever-Signature': signature }));
    } catch (err) {
      status = `failed: ${err.message}`;
    }
    await logAttempt(form, 'webhook', form.webhook_url, status);
  })().catch(() => {});
}

// POST the submission to the form's Google Sheets Apps Script URL, if one
// is configured. Never throws.
function fireSheet({ form, submissionId, fields, submittedAt }) {
  if (!form.sheets_url) return;
  const body = JSON.stringify(submissionPayload({ form, submissionId, fields, submittedAt }));
  (async () => {
    let status;
    try {
      status = String(await postJson(form.sheets_url, body));
    } catch (err) {
      status = `failed: ${err.message}`;
    }
    await logAttempt(form, 'sheets', form.sheets_url, status);
  })().catch(() => {});
}

module.exports = { fireWebhook, fireSheet, submissionPayload };
