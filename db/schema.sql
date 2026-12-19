-- ResumeHub database schema (PostgreSQL 13+).
-- Safe to run more than once.

CREATE TABLE IF NOT EXISTS resumes (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash  bytea       NOT NULL,              -- SHA-256 of the browser's secret edit token
  data        jsonb       NOT NULL,              -- the whole resume (sections, bullets, skills...)
  name        text        GENERATED ALWAYS AS (data->>'name') STORED,
  email       text        GENERATED ALWAYS AS (data->>'email') STORED,
  target_role text        GENERATED ALWAYS AS (data->>'targetRole') STORED,
  template    text        GENERATED ALWAYS AS (data->>'template') STORED,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS resumes_updated_at_idx ON resumes (updated_at);
CREATE INDEX IF NOT EXISTS resumes_email_idx ON resumes (lower(email));

CREATE TABLE IF NOT EXISTS email_log (
  id         bigserial PRIMARY KEY,
  resume_id  uuid        NOT NULL REFERENCES resumes(id) ON DELETE CASCADE,
  sent_to    text        NOT NULL,
  mode       text        NOT NULL CHECK (mode IN ('live', 'test')),
  sent_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS email_log_resume_sent_idx ON email_log (resume_id, sent_at);
