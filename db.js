// Data layer (v3): one async interface, two backends.
//
// Backend selection (environment):
//   - DATABASE_URL set (a postgres:// connection string) -> Neon Postgres
//     over its SQL-over-HTTP endpoint. This is the production backend on
//     Vercel: the database is created from inside the Vercel dashboard
//     (Storage / Marketplace Neon free tier), every instance talks to the
//     same hosted database, and sessions and data are shared, so logins
//     stop bouncing between per-instance /tmp files.
//   - Otherwise -> local SQLite file via Node's built-in node:sqlite
//     (zero npm dependencies either way; the Neon client uses global
//     fetch only).
//
// Local data (uploaded files, the delivery outbox) still lives under
// DATA_DIR: an explicit FORMLEVER_DATA_DIR always wins; on Vercel the only
// writable path is /tmp, so /tmp/formlever-data is used there; locally the
// data folder sits next to this file.
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');

const DATA_DIR =
  process.env.FORMLEVER_DATA_DIR ||
  (process.env.VERCEL ? '/tmp/formlever-data' : path.join(__dirname, 'data'));
fs.mkdirSync(DATA_DIR, { recursive: true });

const now = () => new Date().toISOString();
const newAccessKey = () => crypto.randomBytes(16).toString('hex');

// ---------------------------------------------------------------------------
// Backend primitives: queryAll / queryOne / execute over (sql, args).
// args are positional values for "?" placeholders: string | number | null.
// ---------------------------------------------------------------------------

const DATABASE_URL = process.env.DATABASE_URL || '';
const useNeon = Boolean(DATABASE_URL);

// --- Neon backend (Postgres over HTTP) ---------------------------------------
// Transport is isolated in neonSql() so a live check can fix endpoint
// details in exactly one place. Per Neon's documented HTTP API:
//   POST https://<host>/sql
//   Header: Neon-Connection-String: <the full DATABASE_URL>
//   Body:   {"query": "...", "params": [...]}
//   Reply:  {"rows": [...], "fields": [...], "rowCount": n, "command": "..."}
// <host> is taken from DATABASE_URL exactly as written (a "-pooler" host
// stays pooled). NEON_SQL_URL overrides the endpoint URL wholesale; it
// exists for tests (a local mock) and proxies, and is unset in production.
let NEON_ENDPOINT = null;
if (useNeon) {
  const host = new URL(DATABASE_URL).host;
  NEON_ENDPOINT = process.env.NEON_SQL_URL || `https://${host}/sql`;
}

async function neonSql(query, params = []) {
  const res = await fetch(NEON_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Neon-Connection-String': DATABASE_URL,
    },
    body: JSON.stringify({ query, params }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Neon HTTP ${res.status}: ${text.slice(0, 300)}`);
  }
  return res.json();
}

// The app layer writes SQLite-style "?" placeholders; Postgres wants
// $1..$n in order. No query in this app contains a literal "?" inside a
// string literal, so a straight scan is safe.
function toPostgresPlaceholders(sql) {
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}

// Neon returns 64-bit integers (BIGSERIAL ids, COUNT(*)) as JSON strings
// to avoid precision loss, where SQLite returns numbers. Normalise the
// id-shaped and count columns back to numbers so row objects look the
// same on both backends (the app compares ids with strict equality).
function normalizeNeonRow(row) {
  for (const key of Object.keys(row)) {
    const v = row[key];
    if (
      typeof v === 'string' &&
      /^-?\d+$/.test(v) &&
      (key === 'id' || key === 'n' || key.endsWith('_id'))
    ) {
      row[key] = Number(v);
    }
  }
  return row;
}

async function neonQueryAll(sql, args = []) {
  const data = await neonSql(toPostgresPlaceholders(sql), args);
  return (data.rows || []).map(normalizeNeonRow);
}

// Tables whose primary key is a generated id; INSERTs into them get a
// RETURNING id clause so execute() can report lastInsertRowid like the
// SQLite backend does. (sessions has a TEXT primary key and no id column,
// and no caller needs an insert id from it.)
const ID_TABLES = new Set([
  'users',
  'forms',
  'submissions',
  'payments_log',
  'webhook_logs',
  'form_members',
]);

async function neonExecute(sql, args = []) {
  let text = sql;
  const insert = text.match(/^\s*insert\s+into\s+([a-z_]+)/i);
  if (insert && ID_TABLES.has(insert[1].toLowerCase()) && !/returning/i.test(text)) {
    text = `${text} RETURNING id`;
  }
  const data = await neonSql(toPostgresPlaceholders(text), args);
  const rows = data.rows || [];
  return {
    changes: data.rowCount != null ? data.rowCount : rows.length,
    lastInsertRowid:
      rows.length && rows[0].id != null ? Number(rows[0].id) : null,
  };
}

// --- local SQLite backend ---------------------------------------------------
let sqlite = null;
function localDb() {
  if (!sqlite) sqlite = new DatabaseSync(path.join(DATA_DIR, 'formlever.db'));
  return sqlite;
}

async function localQueryAll(sql, args = []) {
  return localDb().prepare(sql).all(...args);
}

async function localExecute(sql, args = []) {
  const info = localDb().prepare(sql).run(...args);
  return {
    changes: Number(info.changes),
    lastInsertRowid:
      info.lastInsertRowid != null ? Number(info.lastInsertRowid) : null,
  };
}

const queryAll = useNeon ? neonQueryAll : localQueryAll;
const execute = useNeon ? neonExecute : localExecute;

async function queryOne(sql, args = []) {
  const rows = await queryAll(sql, args);
  return rows[0];
}

// ---------------------------------------------------------------------------
// Schema. Same tables and columns on both backends; only the generated-key
// dialect differs (BIGSERIAL on Postgres, INTEGER ... AUTOINCREMENT on
// SQLite). Timestamps stay TEXT holding the app's ISO strings and flags
// stay INTEGER 0/1 on both backends, so stored values round-trip
// identically (views format created_at as an ISO string, and the app
// passes flags as numbers).
//
// CREATE TABLE IF NOT EXISTS does not add columns to an existing table,
// so migrations check the catalog and ALTER TABLE anything missing
// (v1/v2 databases, and the Paddle columns on users).
// ---------------------------------------------------------------------------

const SQLITE_SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    email         TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    plan          TEXT NOT NULL DEFAULT 'free',
    paddle_customer_id    TEXT,
    paddle_subscription_id TEXT,
    paddle_subscription_status TEXT,
    created_at    TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token      TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS forms (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id          INTEGER NOT NULL REFERENCES users(id),
    name             TEXT NOT NULL,
    dest_email       TEXT NOT NULL,
    access_key       TEXT UNIQUE NOT NULL,
    whatsapp_number  TEXT,
    telegram_chat_id TEXT,
    autoreply_enabled INTEGER NOT NULL DEFAULT 0,
    autoreply_message TEXT,
    webhook_url      TEXT,
    webhook_secret   TEXT,
    captcha_provider TEXT,
    captcha_site_key TEXT,
    captcha_secret_key TEXT,
    sheets_url       TEXT,
    created_at       TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS submissions (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    form_id         INTEGER NOT NULL REFERENCES forms(id),
    fields_json     TEXT NOT NULL,
    subject         TEXT,
    delivery_status TEXT NOT NULL,
    attachments_json TEXT,
    autoreply_status TEXT,
    whatsapp_status  TEXT,
    telegram_status  TEXT,
    created_at      TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS webhook_logs (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    form_id    INTEGER NOT NULL REFERENCES forms(id),
    kind       TEXT NOT NULL,
    url        TEXT NOT NULL,
    status     TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS form_members (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    form_id    INTEGER NOT NULL REFERENCES forms(id),
    email      TEXT NOT NULL,
    user_id    INTEGER REFERENCES users(id),
    role       TEXT NOT NULL DEFAULT 'viewer',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS payments_log (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id         INTEGER,
    event_type      TEXT NOT NULL,
    paddle_customer_id     TEXT,
    paddle_subscription_id TEXT,
    status          TEXT,
    payload_json    TEXT,
    created_at      TEXT NOT NULL
  )`,
];

const NEON_SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id            BIGSERIAL PRIMARY KEY,
    email         TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    plan          TEXT NOT NULL DEFAULT 'free',
    paddle_customer_id    TEXT,
    paddle_subscription_id TEXT,
    paddle_subscription_status TEXT,
    created_at    TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token      TEXT PRIMARY KEY,
    user_id    BIGINT NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS forms (
    id               BIGSERIAL PRIMARY KEY,
    user_id          BIGINT NOT NULL REFERENCES users(id),
    name             TEXT NOT NULL,
    dest_email       TEXT NOT NULL,
    access_key       TEXT UNIQUE NOT NULL,
    whatsapp_number  TEXT,
    telegram_chat_id TEXT,
    autoreply_enabled INTEGER NOT NULL DEFAULT 0,
    autoreply_message TEXT,
    webhook_url      TEXT,
    webhook_secret   TEXT,
    captcha_provider TEXT,
    captcha_site_key TEXT,
    captcha_secret_key TEXT,
    sheets_url       TEXT,
    created_at       TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS submissions (
    id              BIGSERIAL PRIMARY KEY,
    form_id         BIGINT NOT NULL REFERENCES forms(id),
    fields_json     TEXT NOT NULL,
    subject         TEXT,
    delivery_status TEXT NOT NULL,
    attachments_json TEXT,
    autoreply_status TEXT,
    whatsapp_status  TEXT,
    telegram_status  TEXT,
    created_at      TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS webhook_logs (
    id         BIGSERIAL PRIMARY KEY,
    form_id    BIGINT NOT NULL REFERENCES forms(id),
    kind       TEXT NOT NULL,
    url        TEXT NOT NULL,
    status     TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS form_members (
    id         BIGSERIAL PRIMARY KEY,
    form_id    BIGINT NOT NULL REFERENCES forms(id),
    email      TEXT NOT NULL,
    user_id    BIGINT REFERENCES users(id),
    role       TEXT NOT NULL DEFAULT 'viewer',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS payments_log (
    id              BIGSERIAL PRIMARY KEY,
    user_id         BIGINT,
    event_type      TEXT NOT NULL,
    paddle_customer_id     TEXT,
    paddle_subscription_id TEXT,
    status          TEXT,
    payload_json    TEXT,
    created_at      TEXT NOT NULL
  )`,
];

const SCHEMA_STATEMENTS = useNeon ? NEON_SCHEMA_STATEMENTS : SQLITE_SCHEMA_STATEMENTS;

const COLUMN_MIGRATIONS = [
  ['users', 'plan', "TEXT NOT NULL DEFAULT 'free'"],
  ['users', 'paddle_customer_id', 'TEXT'],
  ['users', 'paddle_subscription_id', 'TEXT'],
  ['users', 'paddle_subscription_status', 'TEXT'],
  ['forms', 'whatsapp_number', 'TEXT'],
  ['forms', 'telegram_chat_id', 'TEXT'],
  ['forms', 'autoreply_enabled', 'INTEGER NOT NULL DEFAULT 0'],
  ['forms', 'autoreply_message', 'TEXT'],
  ['forms', 'webhook_url', 'TEXT'],
  ['forms', 'webhook_secret', 'TEXT'],
  ['forms', 'captcha_provider', 'TEXT'],
  ['forms', 'captcha_site_key', 'TEXT'],
  ['forms', 'captcha_secret_key', 'TEXT'],
  ['forms', 'sheets_url', 'TEXT'],
  ['submissions', 'attachments_json', 'TEXT'],
  ['submissions', 'autoreply_status', 'TEXT'],
  ['submissions', 'whatsapp_status', 'TEXT'],
  ['submissions', 'telegram_status', 'TEXT'],
];

async function tableColumns(table) {
  if (useNeon) {
    const rows = await queryAll(
      `SELECT column_name AS name FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = ?`,
      [table]
    );
    return rows.map((r) => r.name);
  }
  const rows = await queryAll(`PRAGMA table_info(${table})`);
  return rows.map((r) => r.name);
}

async function ensureSchema() {
  for (const sql of SCHEMA_STATEMENTS) await execute(sql);
  for (const [table, column, definition] of COLUMN_MIGRATIONS) {
    const cols = await tableColumns(table);
    if (!cols.includes(column)) {
      await execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  }
}

// ---------------------------------------------------------------------------
// Domain interface used by the rest of the app. All functions are async on
// both backends.
// ---------------------------------------------------------------------------

// --- users ---
async function insertUser(email, passwordHash, createdAt) {
  const info = await execute(
    'INSERT INTO users (email, password_hash, created_at) VALUES (?, ?, ?)',
    [email, passwordHash, createdAt]
  );
  return info.lastInsertRowid;
}

async function findUserByEmail(email) {
  return queryOne('SELECT * FROM users WHERE email = ?', [email]);
}

async function findUserById(id) {
  return queryOne('SELECT * FROM users WHERE id = ?', [id]);
}

async function findUserByPaddleCustomerId(customerId) {
  if (!customerId) return undefined;
  return queryOne('SELECT * FROM users WHERE paddle_customer_id = ?', [customerId]);
}

// Set a user's plan and (optionally) their Paddle linkage. Pass undefined for
// a Paddle field to leave it unchanged; pass a value (or null) to set it.
async function updateUserPlan(userId, plan, paddle = {}) {
  const sets = ['plan = ?'];
  const args = [plan];
  if (paddle.customerId !== undefined) {
    sets.push('paddle_customer_id = ?');
    args.push(paddle.customerId);
  }
  if (paddle.subscriptionId !== undefined) {
    sets.push('paddle_subscription_id = ?');
    args.push(paddle.subscriptionId);
  }
  if (paddle.subscriptionStatus !== undefined) {
    sets.push('paddle_subscription_status = ?');
    args.push(paddle.subscriptionStatus);
  }
  args.push(userId);
  await execute(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, args);
}

// --- sessions ---
async function insertSession(token, userId, createdAt) {
  await execute('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)', [
    token,
    userId,
    createdAt,
  ]);
}

async function findSession(token) {
  return queryOne('SELECT * FROM sessions WHERE token = ?', [token]);
}

async function deleteSession(token) {
  await execute('DELETE FROM sessions WHERE token = ?', [token]);
}

// --- forms ---
async function insertForm(userId, name, destEmail, accessKey, createdAt) {
  const info = await execute(
    'INSERT INTO forms (user_id, name, dest_email, access_key, created_at) VALUES (?, ?, ?, ?, ?)',
    [userId, name, destEmail, accessKey, createdAt]
  );
  return info.lastInsertRowid;
}

async function listFormsByUser(userId) {
  return queryAll('SELECT * FROM forms WHERE user_id = ? ORDER BY created_at DESC', [
    userId,
  ]);
}

async function findFormById(id) {
  return queryOne('SELECT * FROM forms WHERE id = ?', [id]);
}

async function findFormByKey(accessKey) {
  return queryOne('SELECT * FROM forms WHERE access_key = ?', [accessKey]);
}

async function findFormByUserAndName(userId, name) {
  return queryOne('SELECT * FROM forms WHERE user_id = ? AND name = ?', [userId, name]);
}

async function deleteForm(id, userId) {
  await execute('DELETE FROM forms WHERE id = ? AND user_id = ?', [id, userId]);
}

// Authorization (owner or editor) is checked by the caller via formAccess
// before running this; members are not always the owner, so there is no
// user_id guard here.
async function updateFormSettings(
  destEmail,
  whatsappNumber,
  telegramChatId,
  autoreplyEnabled,
  autoreplyMessage,
  formId
) {
  await execute(
    `UPDATE forms
       SET dest_email = ?, whatsapp_number = ?, telegram_chat_id = ?,
           autoreply_enabled = ?, autoreply_message = ?
     WHERE id = ?`,
    [destEmail, whatsappNumber, telegramChatId, autoreplyEnabled, autoreplyMessage, formId]
  );
}

async function updateFormIntegrations(
  webhookUrl,
  captchaProvider,
  captchaSiteKey,
  captchaSecretKey,
  sheetsUrl,
  formId
) {
  await execute(
    `UPDATE forms
       SET webhook_url = ?, captcha_provider = ?, captcha_site_key = ?,
           captcha_secret_key = ?, sheets_url = ?
     WHERE id = ?`,
    [webhookUrl, captchaProvider, captchaSiteKey, captchaSecretKey, sheetsUrl, formId]
  );
}

async function updateWebhookSecret(secret, formId) {
  await execute('UPDATE forms SET webhook_secret = ? WHERE id = ?', [secret, formId]);
}

// --- webhook / Sheets delivery log ---
async function insertWebhookLog(formId, kind, url, status, createdAt) {
  await execute(
    'INSERT INTO webhook_logs (form_id, kind, url, status, created_at) VALUES (?, ?, ?, ?, ?)',
    [formId, kind, url, status, createdAt]
  );
}

async function listWebhookLogs(formId, limit = 5) {
  return queryAll(
    'SELECT * FROM webhook_logs WHERE form_id = ? ORDER BY id DESC LIMIT ?',
    [formId, limit]
  );
}

async function deleteWebhookLogsByForm(formId) {
  await execute('DELETE FROM webhook_logs WHERE form_id = ?', [formId]);
}

// --- team members ---
// A row starts as a pending invite (user_id NULL) when the invited email has
// no account yet; activateInvites fills user_id in when that email signs up
// (or logs in). Roles: 'viewer' (read submissions) or 'editor' (read +
// change settings). The form owner is not a row here; ownership is forms.user_id.
async function insertFormMember(formId, email, userId, role, createdAt) {
  const info = await execute(
    'INSERT INTO form_members (form_id, email, user_id, role, created_at) VALUES (?, ?, ?, ?, ?)',
    [formId, email, userId, role, createdAt]
  );
  return info.lastInsertRowid;
}

async function findFormMemberByFormAndUser(formId, userId) {
  return queryOne('SELECT * FROM form_members WHERE form_id = ? AND user_id = ?', [
    formId,
    userId,
  ]);
}

async function findFormMemberByFormAndEmail(formId, email) {
  return queryOne('SELECT * FROM form_members WHERE form_id = ? AND email = ?', [
    formId,
    email,
  ]);
}

async function listFormMembers(formId) {
  return queryAll('SELECT * FROM form_members WHERE form_id = ? ORDER BY created_at ASC', [
    formId,
  ]);
}

async function updateFormMemberRole(role, memberId, formId) {
  await execute('UPDATE form_members SET role = ? WHERE id = ? AND form_id = ?', [
    role,
    memberId,
    formId,
  ]);
}

async function deleteFormMember(memberId, formId) {
  await execute('DELETE FROM form_members WHERE id = ? AND form_id = ?', [memberId, formId]);
}

async function deleteFormMembersByForm(formId) {
  await execute('DELETE FROM form_members WHERE form_id = ?', [formId]);
}

async function activateInvites(userId, email) {
  await execute('UPDATE form_members SET user_id = ? WHERE email = ? AND user_id IS NULL', [
    userId,
    email,
  ]);
}

async function listSharedFormsByUser(userId) {
  return queryAll(
    `SELECT f.*, fm.role AS member_role, u.email AS owner_email
       FROM form_members fm
       JOIN forms f ON f.id = fm.form_id
       JOIN users u ON u.id = f.user_id
      WHERE fm.user_id = ?
      ORDER BY f.created_at DESC`,
    [userId]
  );
}

async function countSubmissionsForForm(formId) {
  const row = await queryOne('SELECT COUNT(*) AS n FROM submissions WHERE form_id = ?', [
    formId,
  ]);
  return row ? row.n : 0;
}

// Submissions a user has received in the current calendar month, across all
// of their forms. created_at is stored as a UTC ISO string on both
// backends, so comparing the "YYYY-MM" prefix against the current UTC
// month is exact (and substr() is spelled the same in SQLite and
// Postgres, so one query serves both).
async function countSubmissionsForUserThisMonth(userId) {
  const row = await queryOne(
    `SELECT COUNT(*) AS n
       FROM submissions s
       JOIN forms f ON f.id = s.form_id
      WHERE f.user_id = ?
        AND substr(s.created_at, 1, 7) = ?`,
    [userId, now().slice(0, 7)]
  );
  return row ? row.n : 0;
}

// --- submissions ---
async function insertSubmission(
  formId,
  fieldsJson,
  subject,
  deliveryStatus,
  attachmentsJson,
  autoreplyStatus,
  whatsappStatus,
  telegramStatus,
  createdAt
) {
  const info = await execute(
    `INSERT INTO submissions
       (form_id, fields_json, subject, delivery_status, attachments_json,
        autoreply_status, whatsapp_status, telegram_status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      formId,
      fieldsJson,
      subject,
      deliveryStatus,
      attachmentsJson,
      autoreplyStatus,
      whatsappStatus,
      telegramStatus,
      createdAt,
    ]
  );
  return info.lastInsertRowid;
}

async function listSubmissionsByForm(formId) {
  return queryAll('SELECT * FROM submissions WHERE form_id = ? ORDER BY id DESC', [
    formId,
  ]);
}

async function deleteSubmission(id, userId) {
  await execute(
    `DELETE FROM submissions WHERE id = ?
       AND form_id IN (SELECT id FROM forms WHERE user_id = ?)`,
    [id, userId]
  );
}

async function deleteSubmissionsByForm(formId) {
  await execute('DELETE FROM submissions WHERE form_id = ?', [formId]);
}

// --- payments log ---
async function insertPaymentLog({
  userId = null,
  eventType,
  paddleCustomerId = null,
  paddleSubscriptionId = null,
  status = null,
  payloadJson = null,
  createdAt,
}) {
  await execute(
    `INSERT INTO payments_log
       (user_id, event_type, paddle_customer_id, paddle_subscription_id,
        status, payload_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      eventType,
      paddleCustomerId,
      paddleSubscriptionId,
      status,
      payloadJson,
      createdAt,
    ]
  );
}

async function listPaymentsByUser(userId, limit = 10) {
  return queryAll(
    'SELECT * FROM payments_log WHERE user_id = ? ORDER BY id DESC LIMIT ?',
    [userId, limit]
  );
}

// ---------------------------------------------------------------------------
// Boot: create schema (if needed) and seed the demo account/form used by the
// landing-page live demo. The demo password is documented in the README;
// change it before any real use. Returns the demo form row.
// ---------------------------------------------------------------------------
let initPromise = null;

function init(hashPassword) {
  if (!initPromise) {
    initPromise = (async () => {
      await ensureSchema();
      let demo = await findUserByEmail('demo@example.com');
      if (!demo) {
        const id = await insertUser('demo@example.com', hashPassword('demo12345'), now());
        demo = await findUserById(id);
      }
      let form = await findFormByUserAndName(demo.id, 'Landing page demo');
      if (!form) {
        const id = await insertForm(
          demo.id,
          'Landing page demo',
          'demo@example.com',
          newAccessKey(),
          now()
        );
        form = await findFormById(id);
      }
      return form;
    })();
  }
  return initPromise;
}

module.exports = {
  DATA_DIR,
  now,
  newAccessKey,
  backend: useNeon ? 'neon' : 'sqlite',
  init,
  // users
  insertUser,
  findUserByEmail,
  findUserById,
  findUserByPaddleCustomerId,
  updateUserPlan,
  // sessions
  insertSession,
  findSession,
  deleteSession,
  // forms
  insertForm,
  listFormsByUser,
  findFormById,
  findFormByKey,
  deleteForm,
  updateFormSettings,
  updateFormIntegrations,
  updateWebhookSecret,
  countSubmissionsForForm,
  countSubmissionsForUserThisMonth,
  // webhook / Sheets delivery log
  insertWebhookLog,
  listWebhookLogs,
  deleteWebhookLogsByForm,
  // team members
  insertFormMember,
  findFormMemberByFormAndUser,
  findFormMemberByFormAndEmail,
  listFormMembers,
  updateFormMemberRole,
  deleteFormMember,
  deleteFormMembersByForm,
  activateInvites,
  listSharedFormsByUser,
  // submissions
  insertSubmission,
  listSubmissionsByForm,
  deleteSubmission,
  deleteSubmissionsByForm,
  // payments
  insertPaymentLog,
  listPaymentsByUser,
};
