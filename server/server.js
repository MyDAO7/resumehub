// ResumeHub server: serves the website and the resume API.
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore } from './store.js';
import { createMailer } from './mail.js';
import { resumePdf } from './pdf.js';
import { normalizeResume, isEmail } from './validate.js';
import { createChat, cleanMessages } from './chat.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Simple in-memory rate limiter: `max` hits per `windowMs` per key.
function limiter(max, windowMs) {
  const hits = new Map();
  setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (v.reset < now) hits.delete(k); }, windowMs).unref();
  return key => {
    const now = Date.now(), h = hits.get(key);
    if (!h || h.reset < now) { hits.set(key, { n: 1, reset: now + windowMs }); return true; }
    return ++h.n <= max;
  };
}

export function createApp({ env = process.env, dataDir = env.DATA_DIR || path.join(ROOT, 'data'), store } = {}) {
  const app = express();
  store = store || createStore(env.DATABASE_URL, { ssl: env.DATABASE_SSL === 'true' });
  const mailer = createMailer(env, dataDir);
  const chat = createChat(env);
  const chatLimit = limiter(Number(env.RATE_CHATS_PER_MIN || 20), 60_000);
  const siteUrl = (env.SITE_URL || env.RENDER_EXTERNAL_URL || `http://localhost:${env.PORT || 3000}`).replace(/\/$/, '');
  const writeLimit = limiter(Number(env.RATE_WRITES_PER_MIN || 120), 60_000);
  const emailIpLimit = limiter(Number(env.RATE_EMAILS_PER_HOUR || 10), 3_600_000);
  const EMAILS_PER_RESUME_PER_DAY = Number(env.EMAILS_PER_RESUME_PER_DAY || 5);

  app.disable('x-powered-by');
  const tp = (env.TRUST_PROXY || '').trim();
  if (tp && tp !== 'false') app.set('trust proxy', tp === 'true' ? true : /^\d+$/.test(tp) ? Number(tp) : tp);
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      'X-Frame-Options': 'SAMEORIGIN',
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'self'"
    });
    next();
  });
  app.use(express.json({ limit: '600kb' })); // room for a profile photo

  const api = express.Router();
  const fail = (res, code, error) => res.status(code).json({ error });
  const token = req => req.get('x-edit-token') || '';
  const owned = async (req, res) => {
    const rec = await store.get(req.params.id, token(req));
    if (!rec) fail(res, 404, 'Resume not found, or this browser does not have access to it.');
    return rec;
  };
  const wrap = fn => (req, res, next) => fn(req, res).catch(next);

  api.get('/health', wrap(async (req, res) => {
    let db = 'ok';
    try { await store.ping(); } catch { db = 'down'; }
    res.status(db === 'ok' ? 200 : 503).json({ ok: db === 'ok', db, mail: mailer.live ? 'live' : 'test', chat: chat.enabled ? 'ai' : 'basic' });
  }));

  api.use((req, res, next) => {
    if (req.method !== 'GET' && !writeLimit(req.ip)) return fail(res, 429, 'Too many requests. Wait a minute and try again.');
    next();
  });

  api.post('/resumes', wrap(async (req, res) => {
    const { rec, token } = await store.create(normalizeResume(req.body?.resume));
    res.status(201).json({ id: rec.id, token, resume: rec.resume, updatedAt: rec.updatedAt });
  }));

  api.get('/resumes/:id', wrap(async (req, res) => {
    const rec = await owned(req, res); if (!rec) return;
    res.json({ id: rec.id, resume: rec.resume, updatedAt: rec.updatedAt });
  }));

  api.put('/resumes/:id', wrap(async (req, res) => {
    const rec = await owned(req, res); if (!rec) return;
    const saved = await store.update(rec.id, normalizeResume(req.body?.resume));
    res.json({ id: saved.id, updatedAt: saved.updatedAt });
  }));

  api.delete('/resumes/:id', wrap(async (req, res) => {
    const rec = await owned(req, res); if (!rec) return;
    await store.remove(rec.id);
    res.status(204).end();
  }));

  api.get('/resumes/:id/pdf', wrap(async (req, res) => {
    const rec = await owned(req, res); if (!rec) return;
    const pdf = await resumePdf(rec.resume);
    const name = (rec.resume.name || 'My').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'My';
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${encodeURIComponent(name)}-Resume.pdf"`, 'Cache-Control': 'no-store' });
    res.send(pdf);
  }));

  api.post('/resumes/:id/email', wrap(async (req, res) => {
    const rec = await owned(req, res); if (!rec) return;
    const to = String(req.body?.to || rec.resume.email || '').trim();
    if (!isEmail(to)) return fail(res, 400, 'Enter a valid email address.');
    if (!rec.resume.name) return fail(res, 400, 'Add your name before sending your resume.');
    const recent = await store.emailsSince(rec.id, new Date(Date.now() - 86_400_000));
    if (recent >= EMAILS_PER_RESUME_PER_DAY) return fail(res, 429, `You can email this resume ${EMAILS_PER_RESUME_PER_DAY} times a day. Try again tomorrow, or download the PDF.`);
    if (!emailIpLimit(req.ip)) return fail(res, 429, 'Too many emails from this connection. Try again in an hour.');

    const pdf = await resumePdf(rec.resume);
    try {
      const out = await mailer.sendResume({ to, resume: rec.resume, pdf, siteUrl: siteUrl + '/builder.html' });
      await store.logEmail(rec.id, to, out.live ? 'live' : 'test');
      res.json({ ok: true, to, mode: out.live ? 'live' : 'test' });
    } catch (e) {
      console.error('Email failed:', e.message);
      fail(res, 502, 'We could not send the email right now. Download the PDF instead, or try again later.');
    }
  }));

  // Career chatbot (Claude). Streams plain text chunks.
  api.post('/chat', async (req, res) => {
    if (!chat.enabled) return fail(res, 503, 'The AI assistant is not set up on this server.');
    if (!chatLimit(req.ip)) return fail(res, 429, 'You are sending messages too fast. Wait a moment.');
    const messages = cleanMessages(req.body?.messages);
    if (!messages) return fail(res, 400, 'Send a question.');
    const resume = req.body?.resume ? normalizeResume(req.body.resume) : null;
    if (resume) delete resume.photo;
    res.set({ 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
    try {
      for await (const chunk of chat.reply({ messages, resume })) res.write(chunk);
    } catch (e) {
      const A = chat.Anthropic;
      const msg = e instanceof A.RateLimitError ? 'The assistant is busy right now. Try again in a minute.'
        : e instanceof A.AuthenticationError ? 'The assistant is not configured correctly (check the API key).'
        : 'The assistant could not answer right now. Try again.';
      console.error('Chat error:', e.status || '', e.message);
      if (!res.headersSent) return fail(res, 502, msg);
      res.write('\n\n' + msg);
    }
    res.end();
  });

  api.use((req, res) => fail(res, 404, 'Not found.'));
  app.use('/api', api);
  app.use(express.static(path.join(ROOT, 'public'), { extensions: ['html'] }));

  app.use((err, req, res, next) => {
    if (err.type === 'entity.too.large') return fail(res, 413, 'That resume is too large.');
    if (err.type === 'entity.parse.failed') return fail(res, 400, 'Invalid request.');
    console.error(err);
    fail(res, 500, 'Something went wrong on our side.');
  });

  return { app, mailer, store };
}

// Start when run directly (not when imported by tests).
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.loadEnvFile(path.join(ROOT, '.env')); } catch {}
  const { app, mailer, store } = createApp();
  const port = Number(process.env.PORT || 3000);
  try { await store.migrate(); } catch (e) { console.error('Could not reach the database:', e.message); process.exit(1); }
  mailer.verify().catch(e => console.warn('SMTP check failed:', e.message));
  app.listen(port, () => {
    console.log(`ResumeHub running at http://localhost:${port}`);
    console.log(mailer.live ? 'Email: live (SMTP)' : 'Email: test mode, messages are saved to data/outbox (set SMTP_HOST to send for real)');
  });
}
