// Email delivery (plus the shared outbox + formatting helpers other channels use).
//
// Behaviour when no mail provider is configured: the "email" for every
// submission is appended as one JSON line to data/outbox.jsonl and the
// submission is marked "queued (no mail provider configured)". WhatsApp and
// Telegram queue into the same outbox file with their own "channel" value.
//
// To send real email, set the RESEND_API_KEY environment variable.
// deliverSubmission() and deliverAutoReply() are the only functions that talk
// to the provider, so swapping Resend for anything else means editing this file.
const fs = require('node:fs');
const path = require('node:path');
const { DATA_DIR, now } = require('./db');

const OUTBOX_PATH = path.join(DATA_DIR, 'outbox.jsonl');

const DEFAULT_AUTOREPLY_MESSAGE =
  'Thank you for getting in touch. We have received your message and will reply as soon as we can.';

function appendOutbox(entry) {
  fs.appendFileSync(OUTBOX_PATH, JSON.stringify({ queued_at: now(), ...entry }) + '\n');
}

// Plain-text rendering of a submission, shared by email, WhatsApp and Telegram.
function formatSubmissionText(form, fields, subject) {
  const lines = Object.entries(fields).map(([k, v]) => `${k}: ${v}`);
  return [
    `New submission for form "${form.name}"`,
    subject ? `Subject: ${subject}` : null,
    '',
    ...lines,
    '',
    `Received at ${now()}`,
  ]
    .filter((l) => l !== null)
    .join('\n');
}

async function sendViaResend(email) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: process.env.MAIL_FROM || 'FormLever <onboarding@resend.dev>',
      to: email.to,
      subject: email.subject,
      text: email.body,
    }),
  });
  if (!res.ok) throw new Error(`Resend API error: ${res.status}`);
  return 'sent via Resend';
}

// Notify the form owner about a new submission.
async function deliverSubmission({ form, fields, subject }) {
  const email = {
    channel: 'email',
    kind: 'notification',
    to: form.dest_email,
    subject: subject || `New submission: ${form.name}`,
    body: formatSubmissionText(form, fields, subject),
  };
  if (process.env.RESEND_API_KEY) return sendViaResend(email);
  appendOutbox(email);
  return 'queued (no mail provider configured)';
}

// Send the automatic "we got it" reply back to the person who submitted.
// Body = the form owner's custom message plus a short summary line.
async function deliverAutoReply({ form, fields, to }) {
  const message = (form.autoreply_message || '').trim() || DEFAULT_AUTOREPLY_MESSAGE;
  const summaryBits = Object.entries(fields)
    .slice(0, 3)
    .map(([k, v]) => `${k}: ${String(v).slice(0, 80)}`)
    .join(' · ');
  const email = {
    channel: 'email',
    kind: 'autoreply',
    to,
    subject: 'We received your message',
    body: [
      message,
      '',
      `Summary: your submission to "${form.name}" was received at ${now()}.`,
      summaryBits || null,
    ]
      .filter((l) => l !== null)
      .join('\n'),
  };
  if (process.env.RESEND_API_KEY) return sendViaResend(email);
  appendOutbox(email);
  return 'queued (no mail provider configured)';
}

module.exports = {
  deliverSubmission,
  deliverAutoReply,
  appendOutbox,
  formatSubmissionText,
  DEFAULT_AUTOREPLY_MESSAGE,
  OUTBOX_PATH,
};
