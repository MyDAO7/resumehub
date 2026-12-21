<?php
// Creates the database tables. Run: php db/setup.php
declare(strict_types=1);
require __DIR__ . '/../app/bootstrap.php';

try {
    $db = Database::fromEnv();
    $db->migrate();
    echo "Database ready ({$db->driver}). Tables: resumes, email_log\n";
} catch (Throwable $e) {
    fwrite(STDERR, 'Could not set up the database: ' . $e->getMessage() . "\n");
    exit(1);
}
