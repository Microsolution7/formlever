// Telegram delivery of submissions via the Telegram Bot API.
//
// The bot token comes from the TELEGRAM_BOT_TOKEN environment variable
// (create a bot with @BotFather, see the README). Each form stores the chat
// ID that should receive its submissions.
//
// When a token and a chat ID are both present, the message is really sent and
// the API result (or error) is recorded. When either is missing, the would-be
// message is queued to data/outbox.jsonl with channel "telegram" instead,
// exactly like the other channels. Nothing is ever faked as sent.
const { appendOutbox, formatSubmissionText } = require('./mailer');

async function deliverTelegram({ form, fields, subject }) {
  const text = formatSubmissionText(form, fields, subject);
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = form.telegram_chat_id;

  if (!token || !chatId) {
    appendOutbox({ channel: 'telegram', to: chatId || null, body: text });
    return 'queued (no Telegram bot configured)';
  }

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      return `failed: Telegram API ${res.status} ${data?.description || 'unknown error'}`.trim();
    }
    return 'sent via Telegram';
  } catch (err) {
    return `failed: ${err.message}`;
  }
}

module.exports = { deliverTelegram };
