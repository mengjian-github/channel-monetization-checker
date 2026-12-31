-- Channel Monetization Checker: site tables (orders, plans, saved channels, alerts, contact, events)

CREATE TABLE IF NOT EXISTS shipsite_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  user_sub TEXT NOT NULL,
  user_email TEXT,
  expires_at INTEGER NOT NULL,
  created_at TEXT
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'stripe',
  mode TEXT NOT NULL DEFAULT 'test',
  tier TEXT NOT NULL,
  tier_id TEXT NOT NULL,
  billing_period TEXT NOT NULL,
  amount_usd REAL NOT NULL,
  amount_paid_usd REAL,
  currency TEXT NOT NULL DEFAULT 'usd',
  status TEXT NOT NULL DEFAULT 'pending',
  user_sub TEXT,
  user_id TEXT,
  user_email TEXT,
  stripe_session_id TEXT UNIQUE,
  payment_intent_id TEXT,
  subscription_id TEXT,
  invoice_id TEXT,
  customer_id TEXT,
  current_period_end INTEGER,
  created_at TEXT NOT NULL,
  paid_at TEXT,
  refunded_at TEXT,
  updated_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_sub);
CREATE INDEX IF NOT EXISTS idx_orders_email ON orders(user_email);
CREATE INDEX IF NOT EXISTS idx_orders_sub ON orders(subscription_id);
CREATE INDEX IF NOT EXISTS idx_orders_payment ON orders(payment_intent_id);

CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  client_ref TEXT,
  tier TEXT NOT NULL,
  tier_id TEXT NOT NULL,
  order_id TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  source TEXT NOT NULL DEFAULT 'stripe_verified',
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_plans_user ON plans(user_id);

CREATE TABLE IF NOT EXISTS channels (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  handle TEXT,
  name TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_channels_user ON channels(user_id);

CREATE TABLE IF NOT EXISTS channel_snapshots (
  id TEXT PRIMARY KEY,
  channel_id TEXT NOT NULL,
  subscribers INTEGER NOT NULL DEFAULT 0,
  uploads_90d INTEGER NOT NULL DEFAULT 0,
  watch_hours_12m REAL NOT NULL DEFAULT 0,
  shorts_views_90d INTEGER NOT NULL DEFAULT 0,
  weekly_sub_growth REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_snapshots_channel ON channel_snapshots(channel_id, created_at);

CREATE TABLE IF NOT EXISTS channel_alerts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  channel_id TEXT NOT NULL,
  metric TEXT NOT NULL,
  threshold REAL NOT NULL,
  email TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_alerts_user ON channel_alerts(user_id);

CREATE TABLE IF NOT EXISTS shipsite_usage (
  subject TEXT NOT NULL,
  kind TEXT NOT NULL,
  period TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (subject, kind, period)
);

CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  name TEXT,
  email TEXT NOT NULL,
  message TEXT NOT NULL,
  path TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  sid TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_name ON shipsite_events(name, created_at);

CREATE TABLE IF NOT EXISTS shipsite_webhook_events (
  provider TEXT NOT NULL,
  event_id TEXT NOT NULL,
  kind TEXT,
  mode TEXT,
  received_at TEXT NOT NULL,
  PRIMARY KEY (provider, event_id)
);
