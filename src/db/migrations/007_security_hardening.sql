-- Hardening Keamanan (Claude-BugHunter Audit):
-- 1. session_version pada users untuk invalidasi instan saat logout/ganti sandi/reset
-- 2. revoked_tokens untuk mencabut JWT per-jti saat logout

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS session_version INTEGER NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS revoked_tokens (
  jti_hash TEXT PRIMARY KEY,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_revoked_tokens_expires ON revoked_tokens (expires_at);

GRANT SELECT, INSERT, DELETE ON revoked_tokens TO sipjaki_app;
