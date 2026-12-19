CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS village_history (
  owner_id TEXT NOT NULL,
  group_id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  village TEXT NOT NULL,
  pump TEXT NOT NULL,
  state_json TEXT NOT NULL,
  PRIMARY KEY (owner_id, group_id, revision)
);

CREATE INDEX IF NOT EXISTS idx_village_history_owner_group_rev
  ON village_history (owner_id, group_id, revision DESC);
