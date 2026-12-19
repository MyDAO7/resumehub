# ResumeHub

A career guidance website for students and job seekers. It has a guided resume builder that asks one question at a time, a live preview in four templates, PDF export, emailing the resume to the user, an AI career assistant, an ATS keyword checker, writing tips, common mistakes and career guides.

## What's inside

| Part | Tech | Folder |
|---|---|---|
| Website and builder | Plain HTML, CSS and JavaScript (no build step) | `public/` |
| API server | Node.js 20+ and Express | `server/` |
| Database | PostgreSQL 13+ | `db/schema.sql` |
| PDF resumes | PDFKit | `server/pdf.js` |
| Email | Nodemailer over SMTP (Gmail, Outlook, Brevo, SendGrid...) | `server/mail.js` |
| AI assistant | Claude API (`@anthropic-ai/sdk`) | `server/chat.js` |

```
public/   index.html (home and guides), builder.html (guided builder), resume.js (shared renderer), chat.js (assistant widget)
server/   server.js (routes), store.js (PostgreSQL), pdf.js, mail.js, chat.js, validate.js
db/       schema.sql, setup.js
test/     api.test.js
```

## Run it on your computer

You need **Node.js 20 or newer** and **PostgreSQL**.

1. Create a database user and database (run in a terminal):

   ```bash
   psql -U postgres -c "CREATE USER resumehub WITH PASSWORD 'choose-a-password';"
   psql -U postgres -c "CREATE DATABASE resumehub OWNER resumehub;"
   ```

   On Windows, run these in "SQL Shell (psql)" without the `psql -U postgres -c` part.

2. Install and configure:

   ```bash
   npm install
   cp .env.example .env        # Windows: copy .env.example .env
   ```

   Open `.env` and set `DATABASE_URL`, for example
   `postgres://resumehub:choose-a-password@localhost:5432/resumehub`

3. Create the tables and start the server:

   ```bash
   npm run db:setup
   npm start
   ```

4. Open http://localhost:3000

Without email settings the server runs in **test mode**: "Send it" works, but emails are saved as `.eml` files in `data/outbox/` instead of being delivered. You can open them with any mail app to see what users will get.

## Turn on real email

Fill in the SMTP lines in `.env` and restart. With Gmail:

1. Turn on 2-Step Verification on the Google account.
2. Create an **App password** at https://myaccount.google.com/apppasswords
3. Set:
   ```
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=465
   SMTP_USER=you@gmail.com
   SMTP_PASS=the-16-letter-app-password
   MAIL_FROM="ResumeHub <you@gmail.com>"
   ```

Gmail allows roughly 500 emails a day. For a public site, use a transactional email service (Brevo, SendGrid, Mailgun, Amazon SES) with your own domain so emails don't land in spam.

## Turn on the AI assistant

The chat button works without any setup, using built-in answers to common questions. To make it a real AI assistant, install the Claude SDK (`npm install @anthropic-ai/sdk`, about 34 MB, so it's optional) and add a Claude API key from https://console.anthropic.com to `.env`:

```
ANTHROPIC_API_KEY=sk-ant-...
```

It uses `claude-opus-5-5` by default (change with `CHAT_MODEL`). Each question costs a small amount on your Anthropic account; `RATE_CHATS_PER_MIN` limits how often one visitor can ask. The assistant sees the visitor's current resume draft (without the photo) so it can give specific advice.

## Run the tests

The tests use a separate database:

```bash
psql -U postgres -c "CREATE DATABASE resumehub_test OWNER resumehub;"
TEST_DATABASE_URL=postgres://resumehub:choose-a-password@localhost:5432/resumehub_test npm test
```

## Put it online

Any Node.js host works. One simple setup:

- **Database:** create a free PostgreSQL database on Supabase, Neon or Render. Copy its connection string into `DATABASE_URL` and set `DATABASE_SSL=true`.
- **Server:** deploy this folder to Render or Railway as a Node web service. Build command `npm install`, start command `npm run db:setup && npm start`. Add the `.env` values in the host's environment settings, set `SITE_URL` to your public address and `TRUST_PROXY=true`.

## API

All routes are under `/api`. A resume can only be read or changed with the secret edit token returned when it is created (sent as the `X-Edit-Token` header). The browser keeps it in local storage.

| Method and path | What it does |
|---|---|
| `GET /health` | Server, database, email and assistant status |
| `POST /resumes` | Create a resume. Returns `id` and `token` |
| `GET /resumes/:id` | Read a resume |
| `PUT /resumes/:id` | Save a resume |
| `DELETE /resumes/:id` | Delete a resume and its email log |
| `GET /resumes/:id/pdf` | Download the PDF |
| `POST /resumes/:id/email` | Email the PDF. Body: `{ "to": "address" }` (defaults to the resume's email) |
| `POST /chat` | Ask the assistant. Body: `{ "messages": [...], "resume": {...} }`. Streams plain text |

## Database tables

- `resumes`: one row per resume. The whole resume is stored as JSON in `data`; name, email, target role and template are also exposed as columns for searching and reporting.
- `email_log`: one row per email sent, used for the daily limit.

To switch to another database, rewrite only `server/store.js`; nothing else talks to the database.

## Safety limits

- Edit tokens are stored only as SHA-256 hashes.
- Every field is trimmed and length-capped on the server; photos must be JPEG or PNG data under about 300 KB.
- Each resume can be emailed 5 times a day, and each connection can send 10 emails an hour (change in `.env`).
- The site sends security headers, including a Content Security Policy.

## Known limits

- PDFs use the standard Helvetica and Times fonts, which cover English and most Western European characters. Names in Urdu, Arabic or other scripts need an embedded font; add one in `server/pdf.js` with `doc.registerFont`.
- There are no user accounts yet. A resume belongs to the browser that created it.
