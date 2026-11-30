// WhatsApp delivery of submissions.
//
// Follows the same pattern as src/mailer.js: when no WhatsApp provider is
// configured, the would-be message is appended to data/outbox.jsonl with
// channel "whatsapp" and the submission is marked
// "queued (no WhatsApp provider configured)". Nothing is ever faked as sent.
//
// To go live, configure ONE provider via environment variables:
//   Meta WhatsApp Business Cloud API (recommended, direct from Meta):
//     WHATSAPP_CLOUD_TOKEN       permanent access token from Meta for Developers
//     WHATSAPP_PHONE_NUMBER_ID   the sender phone number ID (not the number itself)
//   Twilio (aggregator):
//     TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN
//     TWILIO_WHATSAPP_FROM       sender number, e.g. +14155238886
// See the README for the full setup notes.
const { appendOutbox, formatSubmissionText } = require('./mailer');

function metaConfigured() {
  return Boolean(process.env.WHATSAPP_CLOUD_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

function twilioConfigured() {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_WHATSAPP_FROM
  );
}

async function deliverWhatsApp({ form, fields, subject }) {
  const text = formatSubmissionText(form, fields, subject);
  const to = form.whatsapp_number;

  if (metaConfigured()) {
    try {
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.WHATSAPP_CLOUD_TOKEN}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: String(to).replace(/[^\d]/g, ''),
            type: 'text',
            text: { body: text },
          }),
        }
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        return `failed: WhatsApp Cloud API ${res.status} ${data?.error?.message || ''}`.trim();
      }
      return 'sent via WhatsApp Cloud API';
    } catch (err) {
      return `failed: ${err.message}`;
    }
  }

  if (twilioConfigured()) {
    try {
      const sid = process.env.TWILIO_ACCOUNT_SID;
      const body = new URLSearchParams({
        From: `whatsapp:${process.env.TWILIO_WHATSAPP_FROM}`,
        To: `whatsapp:${to}`,
        Body: text,
      });
      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: 'POST',
        headers: {
          Authorization:
            'Basic ' +
            Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64'),
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body,
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        return `failed: Twilio ${res.status} ${data?.message || ''}`.trim();
      }
      return 'sent via Twilio WhatsApp';
    } catch (err) {
      return `failed: ${err.message}`;
    }
  }

  appendOutbox({ channel: 'whatsapp', to, body: text });
  return 'queued (no WhatsApp provider configured)';
}

module.exports = { deliverWhatsApp };
