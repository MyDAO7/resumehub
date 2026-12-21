<?php
// Reads settings from the .env file and the real environment.
// Real environment variables win, so hosting dashboards can override the file.
declare(strict_types=1);

final class Env
{
    private static array $values = [];

    public static function load(string $file): void
    {
        if (!is_readable($file)) {
            return;
        }
        foreach (file($file, FILE_IGNORE_NEW_LINES) as $line) {
            $line = trim($line);
            if ($line === '' || $line[0] === '#' || !str_contains($line, '=')) {
                continue;
            }
            [$key, $value] = array_map('trim', explode('=', $line, 2));
            if (preg_match('/^"(.*)"$/s', $value, $m) || preg_match("/^'(.*)'$/s", $value, $m)) {
                $value = $m[1];
            } else {
                $value = trim(preg_replace('/\s+#.*$/', '', $value)); // strip trailing comment
            }
            self::$values[$key] = $value;
        }
    }

    public static function get(string $key, string $default = ''): string
    {
        $real = getenv($key);
        if ($real !== false && $real !== '') {
            return $real;
        }
        $v = self::$values[$key] ?? '';
        return $v !== '' ? $v : $default;
    }

    public static function int(string $key, int $default): int
    {
        $v = self::get($key);
        return ctype_digit($v) ? (int) $v : $default;
    }

    public static function bool(string $key): bool
    {
        return in_array(strtolower(self::get($key)), ['true', '1', 'yes'], true);
    }

    /** Used by tests to change settings at run time. */
    public static function set(string $key, string $value): void
    {
        self::$values[$key] = $value;
    }
}
