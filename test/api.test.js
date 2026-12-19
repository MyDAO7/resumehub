import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createApp } from '../server/server.js';
import { createStore } from '../server/store.js';

// Uses a separate database. Set TEST_DATABASE_URL, e.g. postgres://resumehub:resumehub@localhost:5432/resumehub_test
const DB = process.env.TEST_DATABASE_URL || 'postgres://resumehub:resumehub@localhost:5432/resumehub_test';
let server, base, dir, store;
before(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'rh-'));
  store = createStore(DB);
  await store.migrate();
  const { app } = createApp({ env: {}, dataDir: dir, store });
  server = app.listen(0);
  base = `http://localhost:${server.address().port}/api`;
});
after(async () => { server.close(); await store.close(); await rm(dir, { recursive: true, force: true }); });

const sample = {
  template: 'modern', level: 'student', name: 'Priya Raman', targetRole: 'Junior Developer', email: 'priya@example.com',
  experience: [{ title: 'Intern', company: 'Brightpath', start: 'Jun 2026', end: 'Aug 2026', bullets: ['Built a dashboard used by 5,000 people'] }],
  education: [{ degree: 'B.S. Computer Science', school: 'State University', end: '2027' }],
  skills: ['Python', 'React'], evil: '<script>'
};

test('create, read, update, pdf, email, delete', async () => {
  let r = await fetch(base + '/resumes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ resume: sample }) });
  assert.equal(r.status, 201);
  const { id, token, resume } = await r.json();
  assert.equal(resume.name, 'Priya Raman');
  assert.equal(resume.evil, undefined);
  const h = { 'content-type': 'application/json', 'x-edit-token': token };

  r = await fetch(`${base}/resumes/${id}`);
  assert.equal(r.status, 404, 'no token, no access');
  r = await fetch(`${base}/resumes/${id}`, { headers: { 'x-edit-token': 'wrong' } });
  assert.equal(r.status, 404);

  r = await fetch(`${base}/resumes/${id}`, { method: 'PUT', headers: h, body: JSON.stringify({ resume: { ...sample, summary: 'Updated' } }) });
  assert.equal(r.status, 200);
  r = await fetch(`${base}/resumes/${id}`, { headers: h });
  assert.equal((await r.json()).resume.summary, 'Updated');

  r = await fetch(`${base}/resumes/${id}/pdf`, { headers: h });
  assert.equal(r.headers.get('content-type'), 'application/pdf');
  const pdf = Buffer.from(await r.arrayBuffer());
  assert.equal(pdf.subarray(0, 4).toString(), '%PDF');

  r = await fetch(`${base}/resumes/${id}/email`, { method: 'POST', headers: h, body: JSON.stringify({ to: 'not-an-email' }) });
  assert.equal(r.status, 400);
  r = await fetch(`${base}/resumes/${id}/email`, { method: 'POST', headers: h, body: JSON.stringify({}) });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).mode, 'test');
  assert.equal(await store.emailsSince(id, new Date(0)), 1, 'email is logged in the database');
  const files = await readdir(path.join(dir, 'outbox'));
  assert.equal(files.length, 1);
  const eml = await readFile(path.join(dir, 'outbox', files[0]), 'utf8');
  assert.match(eml, /To: priya@example.com/);
  assert.match(eml, /Priya-Raman-Resume\.pdf/);

  const { rows } = await store.pool.query('SELECT name, target_role FROM resumes WHERE id = $1', [id]);
  assert.deepEqual(rows[0], { name: 'Priya Raman', target_role: 'Junior Developer' });

  r = await fetch(`${base}/resumes/${id}`, { method: 'DELETE', headers: h });
  assert.equal(r.status, 204);
  r = await fetch(`${base}/resumes/${id}`, { headers: h });
  assert.equal(r.status, 404);
});

test('rejects path tricks and bad JSON', async () => {
  let r = await fetch(`${base}/resumes/..%2f..%2fetc%2fpasswd`, { headers: { 'x-edit-token': 'x' } });
  assert.equal(r.status, 404);
  r = await fetch(base + '/resumes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad' });
  assert.equal(r.status, 400);
});

test('email limit per resume', async () => {
  let r = await fetch(base + '/resumes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ resume: sample }) });
  const { id, token } = await r.json();
  const h = { 'content-type': 'application/json', 'x-edit-token': token };
  for (let i = 0; i < 5; i++) await store.logEmail(id, 'priya@example.com', 'test');
  r = await fetch(`${base}/resumes/${id}/email`, { method: 'POST', headers: h, body: '{}' });
  assert.equal(r.status, 429);
  await store.remove(id);
});

test('health reports database status', async () => {
  const r = await fetch(base + '/health');
  assert.deepEqual(await r.json(), { ok: true, db: 'ok', mail: 'test', chat: 'basic' });
});

test('photo is kept only when it is a real image data URL', async () => {
  const good = 'data:image/jpeg;base64,' + Buffer.from('fake-jpeg').toString('base64');
  let r = await fetch(base + '/resumes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ resume: { ...sample, photo: good } }) });
  const a = await r.json();
  assert.equal(a.resume.photo, good);
  r = await fetch(base + '/resumes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ resume: { ...sample, photo: 'javascript:alert(1)' } }) });
  const b = await r.json();
  assert.equal(b.resume.photo, '');
  // PDF still renders even if the image bytes are not a real picture
  r = await fetch(`${base}/resumes/${a.id}/pdf`, { headers: { 'x-edit-token': a.token } });
  assert.equal(r.status, 200);
  await store.remove(a.id); await store.remove(b.id);
});

test('chat says so when the AI assistant is not set up', async () => {
  const r = await fetch(base + '/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'user', content: 'hi' }] }) });
  assert.equal(r.status, 503);
});
