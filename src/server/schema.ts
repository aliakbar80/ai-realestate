/**
 * The same tables work on SQLite (local) and PostgreSQL (deployed). Bump the
 * version whenever a column changes: an old database refuses to open instead of
 * half-working.
 */
export const SCHEMA_VERSION = "7";

export const TABLES = [
  "users",
  "sessions",
  "otp_codes",
  "profiles",
  "preferences",
  "usage",
  "conversations",
  "messages",
  "saved_areas",
  "carts",
  "orders",
  "consults",
  "tickets",
  "notifications",
  "reports",
  "admin_settings",
  "knowledge_docs",
  "admin_audit",
  "chat_logs",
  "env_overrides",
  "catalog",
  "meta",
] as const;

/**
 * Portable SQL: every statement below runs on both engines. Money is BIGINT
 * because a single apartment can be worth more than a 32-bit integer can hold.
 */
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id         TEXT PRIMARY KEY,
  phone      TEXT UNIQUE,
  name       TEXT NOT NULL,
  kind       TEXT NOT NULL DEFAULT 'guest',
  telegram_id TEXT,
  bale_id    TEXT,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_telegram_id ON users(telegram_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_bale_id ON users(bale_id);

CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  last_seen  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS otp_codes (
  phone      TEXT PRIMARY KEY,
  code       TEXT NOT NULL,
  expires_at BIGINT NOT NULL,
  tries      INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  data    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  data    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS usage (
  user_id       TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  plan          TEXT NOT NULL DEFAULT 'free',
  credits       INTEGER NOT NULL DEFAULT 3,
  sent_messages INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS conversations (
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id         TEXT NOT NULL,
  title      TEXT NOT NULL,
  topic      TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, id)
);
CREATE INDEX IF NOT EXISTS conversations_by_user ON conversations(user_id, updated_at);

CREATE TABLE IF NOT EXISTS messages (
  id              TEXT NOT NULL,
  user_id         TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  ord             INTEGER NOT NULL,
  role            TEXT NOT NULL,
  text            TEXT NOT NULL DEFAULT '',
  parts           TEXT,
  activity        TEXT,
  offline         INTEGER NOT NULL DEFAULT 0,
  created_at      TEXT NOT NULL,
  source          TEXT NOT NULL DEFAULT 'text',
  actions         TEXT,
  suggestions     TEXT,
  promo           TEXT,
  panel           TEXT,
  panel_trail     TEXT,
  panel_closed    INTEGER NOT NULL DEFAULT 0,
  status          TEXT,
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id, conversation_id) REFERENCES conversations(user_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS messages_by_conversation ON messages(user_id, conversation_id, ord);

CREATE TABLE IF NOT EXISTS saved_areas (
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slug       TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, slug)
);

CREATE TABLE IF NOT EXISTS carts (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  slug    TEXT
);

CREATE TABLE IF NOT EXISTS orders (
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id          TEXT NOT NULL,
  title       TEXT NOT NULL,
  amount      BIGINT NOT NULL,
  status      TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  course_slug TEXT,
  PRIMARY KEY (user_id, id)
);
CREATE INDEX IF NOT EXISTS orders_by_user ON orders(user_id, created_at);

CREATE TABLE IF NOT EXISTS consults (
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id         TEXT NOT NULL,
  topic      TEXT NOT NULL,
  summary    TEXT NOT NULL,
  day        TEXT NOT NULL,
  slot       TEXT NOT NULL,
  phone      TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, id)
);

CREATE TABLE IF NOT EXISTS tickets (
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id         TEXT NOT NULL,
  category   TEXT NOT NULL,
  message    TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, id)
);

CREATE TABLE IF NOT EXISTS notifications (
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id         TEXT NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  href       TEXT NOT NULL DEFAULT '/',
  created_at TEXT NOT NULL,
  is_read    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, id)
);

CREATE TABLE IF NOT EXISTS reports (
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id         TEXT NOT NULL,
  title      TEXT NOT NULL,
  areas      TEXT NOT NULL,
  budget     BIGINT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, id)
);

CREATE TABLE IF NOT EXISTS admin_settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS env_overrides (
  key        TEXT PRIMARY KEY,
  value_enc  TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_audit (
  id         TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  actor      TEXT NOT NULL,
  action     TEXT NOT NULL,
  detail     TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS admin_audit_by_time ON admin_audit(created_at DESC);

CREATE TABLE IF NOT EXISTS chat_logs (
  id           TEXT PRIMARY KEY,
  created_at   TEXT NOT NULL,
  outcome      TEXT NOT NULL,
  model        TEXT,
  fell_back    INTEGER NOT NULL DEFAULT 0,
  chars_in     INTEGER NOT NULL DEFAULT 0,
  chars_out    INTEGER NOT NULL DEFAULT 0,
  duration_ms  INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS chat_logs_by_time ON chat_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS knowledge_docs (
  id         TEXT PRIMARY KEY,
  title      TEXT NOT NULL,
  content    TEXT NOT NULL,
  tags       TEXT NOT NULL DEFAULT '[]',
  status     TEXT NOT NULL DEFAULT 'published',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS knowledge_by_status ON knowledge_docs(status, updated_at);

CREATE TABLE IF NOT EXISTS catalog (
  kind     TEXT NOT NULL,
  key      TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  data     TEXT NOT NULL,
  PRIMARY KEY (kind, key)
);

CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;
