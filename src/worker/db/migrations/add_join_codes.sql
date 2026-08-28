CREATE TABLE IF NOT EXISTS join_codes (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  code TEXT UNIQUE NOT NULL,
  used_by TEXT,
  used_at TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now')),
  expires_at TEXT,
  FOREIGN KEY (used_by) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_join_codes_tenant ON join_codes(tenant_id);
CREATE INDEX IF NOT EXISTS idx_join_codes_code ON join_codes(code);
