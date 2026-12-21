-- ResumeHub database schema for SQLite (no database server needed; good for quick tests).
-- Safe to run more than once.

CREATE TABLE IF NOT EXISTS resumes (
  id          TEXT PRIMARY KEY,
  token_hash  TEXT NOT NULL,
  data        TEXT NOT NULL,
  name        TEXT NOT NULL DEFAULT '',
  email       TEXT NOT NULL DEFAULT '',
  target_role TEXT NOT NULL DEFAULT '',
  template    TEXT NOT NULL DEFAULT 'modern',
  created_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS resumes_updated_at_idx ON resumes (updated_at);

CREATE TABLE IF NOT EXISTS email_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  resume_id  TEXT NOT NULL REFERENCES resumes(id) ON DELETE CASCADE,
  sent_to    TEXT NOT NULL,
  mode       TEXT NOT NULL CHECK (mode IN ('live', 'test')),
  sent_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS email_log_resume_sent_idx ON email_log (resume_id, sent_at);
