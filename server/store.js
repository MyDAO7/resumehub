// PostgreSQL storage for resumes. This module is the only place that talks to the
// database, so swapping to another database means rewriting just these functions.
import pg from 'pg';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hash = t => createHash('sha256').update(String(t)).digest();
const SCHEMA = new URL('../db/schema.sql', import.meta.url);

export function createStore(databaseUrl, { ssl } = {}) {
  if (!databaseUrl) throw new Error('DATABASE_URL is not set. Copy .env.example to .env and fill it in.');
  const pool = new pg.Pool({
    connectionString: databaseUrl,
    max: 10,
    ssl: ssl ? { rejectUnauthorized: false } : undefined // hosted databases (Supabase, Render, Neon) need SSL
  });
  const row = r => r && { id: r.id, resume: r.data, createdAt: r.created_at, updatedAt: r.updated_at, tokenHash: r.token_hash };

  return {
    pool,
    async migrate() { await pool.query(await readFile(SCHEMA, 'utf8')); },
    async close() { await pool.end(); },
    async ping() { await pool.query('SELECT 1'); },

    async create(resume) {
      const token = randomBytes(24).toString('base64url');
      const { rows } = await pool.query('INSERT INTO resumes (token_hash, data) VALUES ($1, $2) RETURNING *', [hash(token), resume]);
      return { rec: row(rows[0]), token };
    },
    // Returns the resume only when the edit token matches.
    async get(id, token) {
      if (!ID_RE.test(String(id)) || !token) return null;
      const { rows } = await pool.query('SELECT * FROM resumes WHERE id = $1', [id]);
      const rec = row(rows[0]);
      if (!rec) return null;
      const b = hash(token);
      return rec.tokenHash.length === b.length && timingSafeEqual(rec.tokenHash, b) ? rec : null;
    },
    async update(id, resume) {
      const { rows } = await pool.query('UPDATE resumes SET data = $2, updated_at = now() WHERE id = $1 RETURNING *', [id, resume]);
      return row(rows[0]);
    },
    async remove(id) {
      if (ID_RE.test(String(id))) await pool.query('DELETE FROM resumes WHERE id = $1', [id]);
    },
    async emailsSince(id, since) {
      const { rows } = await pool.query('SELECT count(*)::int AS n FROM email_log WHERE resume_id = $1 AND sent_at > $2', [id, since]);
      return rows[0].n;
    },
    async logEmail(id, to, mode) {
      await pool.query('INSERT INTO email_log (resume_id, sent_to, mode) VALUES ($1, $2, $3)', [id, to, mode]);
    }
  };
}
