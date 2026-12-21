<?php
// Simple rate limiter: at most $max hits per $seconds for each key (usually the visitor's IP).
// Counts are kept in small files under data/ratelimit, so it works on any host without extra services.
declare(strict_types=1);

final class RateLimiter
{
    public function __construct(private string $dir)
    {
    }

    public function hit(string $bucket, string $key, int $max, int $seconds): bool
    {
        if (!is_dir($this->dir)) {
            @mkdir($this->dir, 0775, true);
        }
        $file = $this->dir . '/' . $bucket . '-' . hash('sha256', $key) . '.json';
        $fh = @fopen($file, 'c+');
        if (!$fh) {
            return true; // never block visitors because of a file problem
        }
        flock($fh, LOCK_EX);
        $now = time();
        $state = json_decode((string) stream_get_contents($fh), true);
        if (!is_array($state) || ($state['reset'] ?? 0) < $now) {
            $state = ['n' => 0, 'reset' => $now + $seconds];
        }
        $state['n']++;
        ftruncate($fh, 0);
        rewind($fh);
        fwrite($fh, json_encode($state));
        flock($fh, LOCK_UN);
        fclose($fh);
        return $state['n'] <= $max;
    }
}
