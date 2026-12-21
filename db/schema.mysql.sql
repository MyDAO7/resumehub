-- ResumeHub database schema for MySQL 5.7+ / MariaDB 10.3+ (XAMPP, WAMP, cPanel hosting).
-- Safe to run more than once.

CREATE TABLE IF NOT EXISTS resumes (
  id          CHAR(36)     NOT NULL PRIMARY KEY,
  token_hash  CHAR(64)     NOT NULL,              -- SHA-256 of the browser's secret edit token
  data        LONGTEXT     NOT NULL,              -- the whole resume as JSON (sections, bullets, skills...)
  name        VARCHAR(120) NOT NULL DEFAULT '',
  email       VARCHAR(254) NOT NULL DEFAULT '',
  target_role VARCHAR(120) NOT NULL DEFAULT '',
  template    VARCHAR(20)  NOT NULL DEFAULT 'modern',
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX resumes_updated_at_idx (updated_at),
  INDEX resumes_email_idx (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS email_log (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  resume_id  CHAR(36)     NOT NULL,
  sent_to    VARCHAR(254) NOT NULL,
  mode       ENUM('live', 'test') NOT NULL,
  sent_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX email_log_resume_sent_idx (resume_id, sent_at),
  CONSTRAINT email_log_resume_fk FOREIGN KEY (resume_id) REFERENCES resumes (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
