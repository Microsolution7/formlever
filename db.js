// Database layer: SQLite via Node's built-in node:sqlite (no npm packages).
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');

// Data location: an explicit FORMLEVER_DATA_DIR always wins. On Vercel the
// only writable path is /tmp, so use /tmp/formlever-data there; locally (and
// on Render-style hosts) keep the data folder next to this file.
const DATA_DIR =
  process.env.FORMLEVER_DATA_DIR ||
  (process.env.VERCEL ? '/tmp/formlever-data' : path.join(__dirname, 'data'));
fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, 'formlever.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    email         TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    plan          TEXT NOT NULL DEFAULT 'free',
    created_at    TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token      TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS forms (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id          INTEGER NOT NULL REFERENCES users(id),
    name             TEXT NOT NULL,
    dest_email       TEXT NOT NULL,
    access_key       TEXT UNIQUE NOT NULL,
    whatsapp_number  TEXT,
    telegram_chat_id TEXT,
    autoreply_enabled INTEGER NOT NULL DEFAULT 0,
    autoreply_message TEXT,
    created_at       TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS submissions (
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
  );
`);

// Migrations for databases created by v1 (CREATE TABLE IF NOT EXISTS does not
// add new columns to an existing table, so add any that are missing).
function addColumnIfMissing(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}
addColumnIfMissing('users', 'plan', "TEXT NOT NULL DEFAULT 'free'");
addColumnIfMissing('forms', 'whatsapp_number', 'TEXT');
addColumnIfMissing('forms', 'telegram_chat_id', 'TEXT');
addColumnIfMissing('forms', 'autoreply_enabled', 'INTEGER NOT NULL DEFAULT 0');
addColumnIfMissing('forms', 'autoreply_message', 'TEXT');
addColumnIfMissing('submissions', 'attachments_json', 'TEXT');
addColumnIfMissing('submissions', 'autoreply_status', 'TEXT');
addColumnIfMissing('submissions', 'whatsapp_status', 'TEXT');
addColumnIfMissing('submissions', 'telegram_status', 'TEXT');

const now = () => new Date().toISOString();
const newAccessKey = () => crypto.randomBytes(16).toString('hex');

// --- users ---
const insertUser = db.prepare(
  'INSERT INTO users (email, password_hash, created_at) VALUES (?, ?, ?)'
);
const findUserByEmail = db.prepare('SELECT * FROM users WHERE email = ?');
const findUserById = db.prepare('SELECT * FROM users WHERE id = ?');

// --- sessions ---
const insertSession = db.prepare(
  'INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)'
);
const findSession = db.prepare('SELECT * FROM sessions WHERE token = ?');
const deleteSession = db.prepare('DELETE FROM sessions WHERE token = ?');

// --- forms ---
const insertForm = db.prepare(
  'INSERT INTO forms (user_id, name, dest_email, access_key, created_at) VALUES (?, ?, ?, ?, ?)'
);
const listFormsByUser = db.prepare(
  'SELECT * FROM forms WHERE user_id = ? ORDER BY created_at DESC'
);
const findFormById = db.prepare('SELECT * FROM forms WHERE id = ?');
const findFormByKey = db.prepare('SELECT * FROM forms WHERE access_key = ?');
const deleteForm = db.prepare('DELETE FROM forms WHERE id = ? AND user_id = ?');
const countSubmissionsForForm = db.prepare(
  'SELECT COUNT(*) AS n FROM submissions WHERE form_id = ?'
);
const updateFormSettings = db.prepare(
  `UPDATE forms
     SET dest_email = ?, whatsapp_number = ?, telegram_chat_id = ?,
         autoreply_enabled = ?, autoreply_message = ?
   WHERE id = ? AND user_id = ?`
);

// Submissions a user has received in the current calendar month, across all
// of their forms. created_at is stored as a UTC ISO string, and SQLite's
// 'now' is UTC too, so the %Y-%m comparison lines up.
const countSubmissionsForUserThisMonth = db.prepare(
  `SELECT COUNT(*) AS n
     FROM submissions s
     JOIN forms f ON f.id = s.form_id
    WHERE f.user_id = ?
      AND strftime('%Y-%m', s.created_at) = strftime('%Y-%m', 'now')`
);

// --- submissions ---
const insertSubmission = db.prepare(
  `INSERT INTO submissions
     (form_id, fields_json, subject, delivery_status, attachments_json,
      autoreply_status, whatsapp_status, telegram_status, created_at)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
);
const listSubmissionsByForm = db.prepare(
  'SELECT * FROM submissions WHERE form_id = ? ORDER BY id DESC'
);
const deleteSubmission = db.prepare(
  `DELETE FROM submissions WHERE id = ?
     AND form_id IN (SELECT id FROM forms WHERE user_id = ?)`
);
const deleteSubmissionsByForm = db.prepare('DELETE FROM submissions WHERE form_id = ?');

// Seed a demo account + demo form (used by the landing-page live demo).
// The demo password is documented in the README; change it before any real use.
function seedDemo(hashPassword) {
  let demo = findUserByEmail.get('demo@example.com');
  if (!demo) {
    const info = insertUser.run('demo@example.com', hashPassword('demo12345'), now());
    demo = findUserById.get(info.lastInsertRowid);
  }
  let form = db
    .prepare('SELECT * FROM forms WHERE user_id = ? AND name = ?')
    .get(demo.id, 'Landing page demo');
  if (!form) {
    const info = insertForm.run(
      demo.id,
      'Landing page demo',
      'demo@example.com',
      newAccessKey(),
      now()
    );
    form = findFormById.get(info.lastInsertRowid);
  }
  return form;
}

module.exports = {
  db,
  DATA_DIR,
  now,
  newAccessKey,
  insertUser,
  findUserByEmail,
  findUserById,
  insertSession,
  findSession,
  deleteSession,
  insertForm,
  listFormsByUser,
  findFormById,
  findFormByKey,
  deleteForm,
  countSubmissionsForForm,
  updateFormSettings,
  countSubmissionsForUserThisMonth,
  insertSubmission,
  listSubmissionsByForm,
  deleteSubmission,
  deleteSubmissionsByForm,
  seedDemo,
};
