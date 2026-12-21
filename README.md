# ResumeHub

A career guidance website for students and job seekers. It has a guided resume builder that asks one question at a time, a live preview in four templates, PDF export, emailing the resume to the user, an AI career assistant, an ATS keyword checker, writing tips, common mistakes and career guides.

## What's inside

| Part | Tech | Folder |
|---|---|---|
| Website and builder | HTML, CSS and JavaScript (no build step) | `public/` |
| API (backend) | PHP 8.1+ (plain PHP, no framework) | `app/`, `public/api.php` |
| Database | MySQL / MariaDB, PostgreSQL or SQLite through PDO | `db/` |
| PDF resumes | FPDF (included in `lib/`) | `app/ResumePdf.php` |
| Email | PHPMailer over SMTP (included in `lib/`) | `app/Mailer.php` |
| AI assistant (optional) | Claude API through the Anthropic PHP SDK | `app/ChatAssistant.php` |

```
public/     index.html, builder.html, css, js   + api.php (the API entry point) and .htaccess
app/        Api.php (routes), Database.php, Validator.php, ResumePdf.php, Mailer.php, ChatAssistant.php, RateLimiter.php, Env.php
db/         schema.mysql.sql, schema.pgsql.sql, schema.sqlite.sql, setup.php
lib/        FPDF and PHPMailer (copied in, so no Composer is needed)
tests/      api_test.php
router.php  lets PHP's built-in server run the site
```

Nothing to compile and no `composer install` needed: PHP with the PDO extension for your database is enough.

## API

| Method | Path | What it does |
|---|---|---|
| GET | `/api/health` | Is the server, database, email and AI ready? |
| POST | `/api/resumes` | Save a new resume. Returns its id and a secret edit token |
| GET / PUT / DELETE | `/api/resumes/{id}` | Read, update or delete (send the token in the `X-Edit-Token` header) |
| GET | `/api/resumes/{id}/pdf` | Download the resume as a PDF |
| POST | `/api/resumes/{id}/email` | Email the PDF to `{ "to": "..." }` (or to the resume's own email) |
| POST | `/api/chat` | Ask the AI career assistant (streams the answer) |

Every resume is stored as JSON in the `resumes` table, with the name, email, target role and template in their own columns for searching. Each email sent is recorded in `email_log`, which also enforces the "5 emails per resume per day" limit. Only the SHA-256 hash of the edit token is stored.

## Run it on Linux / WSL (Kali, Ubuntu)

1. Install PHP and its database drivers:

   ```bash
   sudo apt update
   sudo apt install -y php-cli php-pgsql php-mysql php-sqlite3 php-mbstring php-curl php-gd
   ```

2. Create a database. With **PostgreSQL**:

   ```bash
   sudo -u postgres psql -c "CREATE USER resumehub WITH PASSWORD 'change-me';"
   sudo -u postgres psql -c "CREATE DATABASE resumehub OWNER resumehub;"
   ```

   Or with **MySQL / MariaDB**:

   ```bash
   sudo mysql -e "CREATE DATABASE resumehub CHARACTER SET utf8mb4; CREATE USER 'resumehub'@'localhost' IDENTIFIED BY 'change-me'; GRANT ALL ON resumehub.* TO 'resumehub'@'localhost';"
   ```

3. Copy the settings file and put your database details in it (`DB_DRIVER`, `DB_USER`, `DB_PASSWORD`):

   ```bash
   cp .env.example .env
   nano .env
   ```

4. Create the tables and start the site:

   ```bash
   php db/setup.php
   php -S localhost:8000 -t public router.php
   ```

5. Open http://localhost:8000

## Run it with XAMPP (Windows)

1. Copy the whole `resumehub` folder into `C:\xampp\htdocs\`.
2. Start **Apache** and **MySQL** in the XAMPP Control Panel.
3. Open http://localhost/phpmyadmin, click **New**, create a database called `resumehub`.
4. Copy `.env.example` to `.env` and set:
   ```
   DB_DRIVER=mysql
   DB_USER=root
   DB_PASSWORD=
   ```
5. Create the tables: open the **Shell** in XAMPP and run `php htdocs/resumehub/db/setup.php`
   (or in phpMyAdmin, open the database, click **Import** and choose `db/schema.mysql.sql`).
6. Open http://localhost/resumehub/

The `.htaccess` files send visitors to `public/` and block access to the code, settings and data folders.

## Turn on real email

Without SMTP settings the site runs in **test mode**: "Send it" works, but each email is saved as an `.eml` file in `data/outbox/` instead of being delivered. Open one with any mail app to see what users get.

To send for real with Gmail, turn on 2-Step Verification, create an **App password** (Google Account > Security > App passwords), then set in `.env`:

```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_USER=you@gmail.com
SMTP_PASS=your16letterapppassword
MAIL_FROM="ResumeHub <you@gmail.com>"
```

## Turn on the AI assistant (optional)

Without it, the chat bubble answers common questions from a built-in list. For real AI answers:

```bash
composer require anthropic-ai/sdk guzzlehttp/guzzle
```

and set `ANTHROPIC_API_KEY` in `.env` (create a key at https://platform.claude.com). The assistant uses Claude Opus 5.5 at low effort and streams its answer. If the model declines a request, the API retries it on a fallback model.

## Tests

```bash
php tests/api_test.php
```

This starts the site on a spare port with a throwaway SQLite database and checks every API route: saving, access with and without the token, all four PDF templates, a photo, test-mode email and its daily limit, bad input and the web pages. To run the same tests on PostgreSQL or MySQL:

```bash
TEST_DATABASE_URL=postgres://resumehub:change-me@localhost:5432/resumehub_test php tests/api_test.php
TEST_DATABASE_URL=mysql://resumehub:change-me@localhost:3306/resumehub_test php tests/api_test.php
```

## Hosting

- **Shared PHP hosting** (InfinityFree, 000webhost, cPanel): upload the folder, create a MySQL database in the panel, put its details in `.env`, import `db/schema.mysql.sql` in phpMyAdmin.
- **Render / Railway**: they have no built-in PHP, so they use the included `Dockerfile`. On Render: New > Blueprint > pick this repo (`render.yaml` also creates a free PostgreSQL database).

## Security notes

- Resumes can only be read or changed with the secret token the browser got when the resume was created.
- All input is cleaned and size-limited (`app/Validator.php`); unknown fields are dropped.
- All database queries use prepared statements.
- Writes, emails and chat messages are rate limited per IP address.
- Security headers (CSP, nosniff, frame options) are sent on every API response.
