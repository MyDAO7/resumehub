<?php
// The ResumeHub JSON API. public/api.php sends every /api/... request here.
//
//   GET    /api/health                 is the server, database, email and AI ready?
//   POST   /api/resumes                save a new resume, returns its id and secret edit token
//   GET    /api/resumes/{id}           read a resume       (needs the X-Edit-Token header)
//   PUT    /api/resumes/{id}           update a resume     (needs the token)
//   DELETE /api/resumes/{id}           delete a resume     (needs the token)
//   GET    /api/resumes/{id}/pdf       download it as a PDF (needs the token)
//   POST   /api/resumes/{id}/email     email the PDF       (needs the token)
//   POST   /api/chat                   ask the AI career assistant (streams text)
declare(strict_types=1);

final class HttpError extends Exception
{
}

final class Api
{
    private const MAX_BODY = 600 * 1024; // room for a profile photo

    private ?Database $db = null;
    private string $dataDir;
    private RateLimiter $limits;
    private ?array $body = null;

    public function __construct()
    {
        $this->dataDir = Env::get('DATA_DIR', ROOT . '/data');
        $this->limits = new RateLimiter($this->dataDir . '/ratelimit');
    }

    private function db(): Database
    {
        return $this->db ??= Database::fromEnv();
    }

    public static function securityHeaders(): void
    {
        header_remove('X-Powered-By');
        header('X-Content-Type-Options: nosniff');
        header('Referrer-Policy: same-origin');
        header('X-Frame-Options: SAMEORIGIN');
        header("Content-Security-Policy: default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'self'");
    }

    private static function json(int $status, mixed $data): void
    {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }

    private static function fail(int $status, string $message): never
    {
        throw new HttpError($message, $status);
    }

    private function ip(): string
    {
        if (Env::bool('TRUST_PROXY') && !empty($_SERVER['HTTP_X_FORWARDED_FOR'])) {
            return trim(explode(',', $_SERVER['HTTP_X_FORWARDED_FOR'])[0]);
        }
        return $_SERVER['REMOTE_ADDR'] ?? 'unknown';
    }

    private function token(): string
    {
        return (string) ($_SERVER['HTTP_X_EDIT_TOKEN'] ?? '');
    }

    /** The JSON request body as an array. */
    private function body(): array
    {
        if ($this->body !== null) {
            return $this->body;
        }
        if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > self::MAX_BODY) {
            self::fail(413, 'That resume is too large.');
        }
        $raw = (string) file_get_contents('php://input', false, null, 0, self::MAX_BODY + 1);
        if (strlen($raw) > self::MAX_BODY) {
            self::fail(413, 'That resume is too large.');
        }
        if (trim($raw) === '') {
            return $this->body = [];
        }
        $data = json_decode($raw, true);
        if (!is_array($data)) {
            self::fail(400, 'Invalid request.');
        }
        return $this->body = $data;
    }

    private function owned(string $id): array
    {
        return $this->db()->get($id, $this->token())
            ?? self::fail(404, 'Resume not found, or this browser does not have access to it.');
    }

    private function siteUrl(): string
    {
        $url = Env::get('SITE_URL');
        if ($url === '') {
            $https = ($_SERVER['HTTPS'] ?? '') === 'on' || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
            $base = preg_replace('#/api(/.*)?$#', '', parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '');
            $url = ($https ? 'https' : 'http') . '://' . ($_SERVER['HTTP_HOST'] ?? 'localhost') . $base;
        }
        return rtrim($url, '/');
    }

    /** Handles one request. $path is the part after /api, such as /resumes/abc/pdf. */
    public function handle(string $method, string $path): void
    {
        self::securityHeaders();
        try {
            $this->route($method, $path === '' ? '/' : $path);
        } catch (HttpError $e) {
            self::json($e->getCode(), ['error' => $e->getMessage()]);
        } catch (Throwable $e) {
            error_log('ResumeHub error: ' . $e);
            if (!headers_sent()) {
                self::json(500, ['error' => 'Something went wrong on our side.']);
            }
        }
    }

    private function route(string $method, string $path): void
    {
        if ($method === 'GET' && $path === '/health') {
            $this->health();
            return;
        }
        if ($method !== 'GET' && !$this->limits->hit('write', $this->ip(), Env::int('RATE_WRITES_PER_MIN', 120), 60)) {
            self::fail(429, 'Too many requests. Wait a minute and try again.');
        }
        if ($method === 'POST' && $path === '/chat') {
            $this->chat();
            return;
        }
        if ($path === '/resumes' && $method === 'POST') {
            $this->create();
            return;
        }
        if (preg_match('#^/resumes/([^/]+)(/pdf|/email)?$#', $path, $m)) {
            $id = rawurldecode($m[1]);
            $action = $m[2] ?? '';
            match (true) {
                $action === '' && $method === 'GET' => $this->read($id),
                $action === '' && $method === 'PUT' => $this->update($id),
                $action === '' && $method === 'DELETE' => $this->delete($id),
                $action === '/pdf' && $method === 'GET' => $this->pdf($id),
                $action === '/email' && $method === 'POST' => $this->email($id),
                default => self::fail(404, 'Not found.'),
            };
            return;
        }
        self::fail(404, 'Not found.');
    }

    private function health(): void
    {
        $db = 'ok';
        try {
            $this->db()->ping();
        } catch (Throwable $e) {
            error_log('ResumeHub database check failed: ' . $e->getMessage());
            $db = 'down';
        }
        self::json($db === 'ok' ? 200 : 503, [
            'ok' => $db === 'ok',
            'db' => $db,
            'mail' => (new Mailer($this->dataDir))->live ? 'live' : 'test',
            'chat' => ChatAssistant::enabled() ? 'ai' : 'basic',
            'backend' => 'php',
        ]);
    }

    private function create(): void
    {
        [$rec, $token] = $this->db()->create(Validator::resume($this->body()['resume'] ?? null));
        self::json(201, ['id' => $rec['id'], 'token' => $token, 'resume' => $rec['resume'], 'updatedAt' => $rec['updatedAt']]);
    }

    private function read(string $id): void
    {
        $rec = $this->owned($id);
        self::json(200, ['id' => $rec['id'], 'resume' => $rec['resume'], 'updatedAt' => $rec['updatedAt']]);
    }

    private function update(string $id): void
    {
        $rec = $this->owned($id);
        $saved = $this->db()->update($rec['id'], Validator::resume($this->body()['resume'] ?? null));
        self::json(200, ['id' => $saved['id'], 'updatedAt' => $saved['updatedAt']]);
    }

    private function delete(string $id): void
    {
        $rec = $this->owned($id);
        $this->db()->remove($rec['id']);
        http_response_code(204);
    }

    private function pdf(string $id): void
    {
        $rec = $this->owned($id);
        $pdf = ResumePdf::render($rec['resume']);
        http_response_code(200);
        header('Content-Type: application/pdf');
        header('Content-Disposition: attachment; filename="' . rawurlencode(ResumePdf::fileName($rec['resume'])) . '"');
        header('Content-Length: ' . strlen($pdf));
        header('Cache-Control: no-store');
        echo $pdf;
    }

    private function email(string $id): void
    {
        $rec = $this->owned($id);
        $resume = $rec['resume'];
        $to = trim((string) ($this->body()['to'] ?? '') ?: $resume['email']);
        if (!Validator::isEmail($to)) {
            self::fail(400, 'Enter a valid email address.');
        }
        if ($resume['name'] === '') {
            self::fail(400, 'Add your name before sending your resume.');
        }
        $perDay = Env::int('EMAILS_PER_RESUME_PER_DAY', 5);
        if ($this->db()->emailsSince($rec['id'], new DateTimeImmutable('-1 day')) >= $perDay) {
            self::fail(429, "You can email this resume $perDay times a day. Try again tomorrow, or download the PDF.");
        }
        if (!$this->limits->hit('email', $this->ip(), Env::int('RATE_EMAILS_PER_HOUR', 10), 3600)) {
            self::fail(429, 'Too many emails from this connection. Try again in an hour.');
        }
        try {
            $out = (new Mailer($this->dataDir))->sendResume($to, $resume, ResumePdf::render($resume), $this->siteUrl() . '/builder.html');
        } catch (Throwable $e) {
            error_log('ResumeHub email failed: ' . $e->getMessage());
            self::fail(502, 'We could not send the email right now. Download the PDF instead, or try again later.');
        }
        $this->db()->logEmail($rec['id'], $to, $out['live'] ? 'live' : 'test');
        self::json(200, ['ok' => true, 'to' => $to, 'mode' => $out['live'] ? 'live' : 'test']);
    }

    private function chat(): void
    {
        if (!ChatAssistant::enabled()) {
            self::fail(503, 'The AI assistant is not set up on this server.');
        }
        if (!$this->limits->hit('chat', $this->ip(), Env::int('RATE_CHATS_PER_MIN', 20), 60)) {
            self::fail(429, 'You are sending messages too fast. Wait a moment.');
        }
        $body = $this->body();
        $messages = ChatAssistant::cleanMessages($body['messages'] ?? null);
        if (!$messages) {
            self::fail(400, 'Send a question.');
        }
        $resume = isset($body['resume']) ? Validator::resume($body['resume']) : null;
        if ($resume) {
            unset($resume['photo']);
        }

        // Stream the answer as plain text while it is written.
        @ini_set('zlib.output_compression', '0');
        while (ob_get_level() > 0) {
            ob_end_flush();
        }
        $started = false;
        $write = function (string $chunk) use (&$started): void {
            if (!$started) {
                http_response_code(200);
                header('Content-Type: text/plain; charset=utf-8');
                header('Cache-Control: no-store');
                header('X-Accel-Buffering: no');
                $started = true;
            }
            echo $chunk;
            flush();
        };
        try {
            ChatAssistant::reply($messages, $resume, $write);
        } catch (Throwable $e) {
            $msg = match (true) {
                $e instanceof \Anthropic\Core\Exceptions\RateLimitException => 'The assistant is busy right now. Try again in a minute.',
                $e instanceof \Anthropic\Core\Exceptions\AuthenticationException => 'The assistant is not configured correctly (check the API key).',
                default => 'The assistant could not answer right now. Try again.',
            };
            error_log('ResumeHub chat error: ' . $e->getMessage());
            if (!$started) {
                self::fail(502, $msg);
            }
            $write("\n\n" . $msg);
        }
    }
}
