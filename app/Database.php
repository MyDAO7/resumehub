<?php
// All database access lives here. Works with PostgreSQL, MySQL/MariaDB and SQLite through PDO.
// Choose one in .env with DB_DRIVER (or a DATABASE_URL).
declare(strict_types=1);

final class Database
{
    public readonly PDO $pdo;
    public readonly string $driver;

    public function __construct(PDO $pdo)
    {
        $this->pdo = $pdo;
        $this->pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $this->pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
        $this->driver = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME);
        // Store and compare all times in UTC.
        match ($this->driver) {
            'pgsql' => $pdo->exec("SET TIME ZONE 'UTC'"),
            'mysql' => $pdo->exec("SET time_zone = '+00:00'"),
            'sqlite' => $pdo->exec('PRAGMA foreign_keys = ON'),
            default => null,
        };
    }

    /** Connects using the settings in .env. */
    public static function fromEnv(): self
    {
        $driver = Env::get('DB_DRIVER');
        $host = Env::get('DB_HOST', 'localhost');
        $port = Env::get('DB_PORT');
        $name = Env::get('DB_NAME', 'resumehub');
        $user = Env::get('DB_USER');
        $pass = Env::get('DB_PASSWORD');

        // A DATABASE_URL such as postgres://user:pass@host:5432/db (from Render, Supabase, Neon...) also works.
        $url = Env::get('DATABASE_URL');
        if ($url !== '' && ($u = parse_url($url)) && isset($u['scheme'])) {
            $driver = match ($u['scheme']) {
                'postgres', 'postgresql' => 'pgsql',
                'mysql', 'mariadb' => 'mysql',
                default => $driver,
            };
            $host = $u['host'] ?? $host;
            $port = isset($u['port']) ? (string) $u['port'] : $port;
            $name = isset($u['path']) ? ltrim($u['path'], '/') : $name;
            $user = isset($u['user']) ? urldecode($u['user']) : $user;
            $pass = isset($u['pass']) ? urldecode($u['pass']) : $pass;
        }
        $driver = $driver ?: 'mysql';

        $opts = [PDO::ATTR_TIMEOUT => 5];
        switch ($driver) {
            case 'pgsql':
                $ssl = Env::bool('DB_SSL') || Env::bool('DATABASE_SSL') ? ';sslmode=require' : '';
                $dsn = "pgsql:host=$host;port=" . ($port ?: '5432') . ";dbname=$name$ssl";
                break;
            case 'mysql':
                $dsn = "mysql:host=$host;port=" . ($port ?: '3306') . ";dbname=$name;charset=utf8mb4";
                break;
            case 'sqlite':
                $file = $name === 'resumehub' ? ROOT . '/data/resumehub.sqlite' : $name;
                if ($file !== ':memory:' && !is_dir(dirname($file))) {
                    mkdir(dirname($file), 0775, true);
                }
                $dsn = "sqlite:$file";
                $user = $pass = null;
                break;
            default:
                throw new RuntimeException("Unknown DB_DRIVER \"$driver\". Use mysql, pgsql or sqlite.");
        }
        if (!in_array($driver, PDO::getAvailableDrivers(), true)) {
            throw new RuntimeException("PHP's PDO driver for $driver is not installed (see README: Install PHP).");
        }
        return new self(new PDO($dsn, $user ?: null, $pass ?: null, $opts));
    }

    /** Creates the tables if they do not exist yet. */
    public function migrate(): void
    {
        $sql = file_get_contents(ROOT . "/db/schema.{$this->driver}.sql");
        $sql = preg_replace('/^\s*--.*$/m', '', $sql); // drop comment lines
        foreach (array_filter(array_map('trim', explode(';', $sql))) as $statement) {
            try {
                $this->pdo->exec($statement);
            } catch (PDOException $e) {
                // MySQL has no CREATE INDEX IF NOT EXISTS: ignore "duplicate index name".
                if (!($this->driver === 'mysql' && str_contains($e->getMessage(), '1061'))) {
                    throw $e;
                }
            }
        }
    }

    public function ping(): void
    {
        $this->pdo->query('SELECT 1');
    }

    public static function newId(): string
    {
        $b = random_bytes(16);
        $b[6] = chr((ord($b[6]) & 0x0f) | 0x40); // UUID version 4
        $b[8] = chr((ord($b[8]) & 0x3f) | 0x80);
        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($b), 4));
    }

    public static function validId(string $id): bool
    {
        return (bool) preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $id);
    }

    private static function json(array $resume): string
    {
        return json_encode($resume, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    }

    private static function iso(string $t): string
    {
        return (new DateTimeImmutable($t, new DateTimeZone('UTC')))->format('Y-m-d\TH:i:s.v\Z');
    }

    private function row(?array $r): ?array
    {
        if (!$r) {
            return null;
        }
        return [
            'id' => $r['id'],
            'resume' => json_decode($r['data'], true),
            'tokenHash' => $r['token_hash'],
            'createdAt' => self::iso($r['created_at']),
            'updatedAt' => self::iso($r['updated_at']),
        ];
    }

    // In PostgreSQL the token hash is stored as bytea and name/email/role/template are generated columns.
    private function selectCols(): string
    {
        return $this->driver === 'pgsql'
            ? "id::text AS id, encode(token_hash, 'hex') AS token_hash, data::text AS data, created_at::text AS created_at, updated_at::text AS updated_at"
            : 'id, token_hash, data, created_at, updated_at';
    }

    /** Saves a new resume and returns [record, secret edit token]. */
    public function create(array $resume): array
    {
        $id = self::newId();
        $token = rtrim(strtr(base64_encode(random_bytes(24)), '+/', '-_'), '=');
        $hash = hash('sha256', $token);
        if ($this->driver === 'pgsql') {
            $st = $this->pdo->prepare("INSERT INTO resumes (id, token_hash, data) VALUES (:id, decode(:h, 'hex'), CAST(:d AS jsonb))");
            $st->execute(['id' => $id, 'h' => $hash, 'd' => self::json($resume)]);
        } else {
            $st = $this->pdo->prepare('INSERT INTO resumes (id, token_hash, data, name, email, target_role, template)
                VALUES (:id, :h, :d, :n, :e, :r, :t)');
            $st->execute(['id' => $id, 'h' => $hash, 'd' => self::json($resume)] + self::columns($resume));
        }
        return [$this->find($id), $token];
    }

    private static function columns(array $r): array
    {
        return ['n' => $r['name'], 'e' => $r['email'], 'r' => $r['targetRole'], 't' => $r['template']];
    }

    private function find(string $id): ?array
    {
        $st = $this->pdo->prepare('SELECT ' . $this->selectCols() . ' FROM resumes WHERE id = :id');
        $st->execute(['id' => $id]);
        return $this->row($st->fetch() ?: null);
    }

    /** Returns the resume only when the edit token matches. */
    public function get(string $id, string $token): ?array
    {
        if (!self::validId($id) || $token === '') {
            return null;
        }
        $rec = $this->find(strtolower($id));
        return $rec && hash_equals($rec['tokenHash'], hash('sha256', $token)) ? $rec : null;
    }

    public function update(string $id, array $resume): array
    {
        if ($this->driver === 'pgsql') {
            $st = $this->pdo->prepare('UPDATE resumes SET data = CAST(:d AS jsonb), updated_at = now() WHERE id = :id');
            $st->execute(['id' => $id, 'd' => self::json($resume)]);
        } else {
            $st = $this->pdo->prepare('UPDATE resumes SET data = :d, name = :n, email = :e, target_role = :r, template = :t,
                updated_at = CURRENT_TIMESTAMP WHERE id = :id');
            $st->execute(['id' => $id, 'd' => self::json($resume)] + self::columns($resume));
        }
        return $this->find($id);
    }

    public function remove(string $id): void
    {
        if (self::validId($id)) {
            $this->pdo->prepare('DELETE FROM email_log WHERE resume_id = :id')->execute(['id' => $id]);
            $this->pdo->prepare('DELETE FROM resumes WHERE id = :id')->execute(['id' => $id]);
        }
    }

    /** How many emails this resume has sent since a time (UTC). */
    public function emailsSince(string $id, DateTimeInterface $since): int
    {
        $st = $this->pdo->prepare('SELECT COUNT(*) FROM email_log WHERE resume_id = :id AND sent_at > :since');
        $st->execute(['id' => $id, 'since' => $since->format('Y-m-d H:i:s')]);
        return (int) $st->fetchColumn();
    }

    public function logEmail(string $id, string $to, string $mode): void
    {
        $this->pdo->prepare('INSERT INTO email_log (resume_id, sent_to, mode) VALUES (:id, :to, :m)')
            ->execute(['id' => $id, 'to' => $to, 'm' => $mode]);
    }
}
