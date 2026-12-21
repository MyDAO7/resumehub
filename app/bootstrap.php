<?php
// Loads settings and the classes every request needs.
declare(strict_types=1);

define('ROOT', dirname(__DIR__));

require ROOT . '/lib/fpdf/fpdf.php';
require ROOT . '/lib/phpmailer/Exception.php';
require ROOT . '/lib/phpmailer/PHPMailer.php';
require ROOT . '/lib/phpmailer/SMTP.php';
// Optional Composer packages (only the AI assistant needs them).
if (is_file(ROOT . '/vendor/autoload.php')) {
    require ROOT . '/vendor/autoload.php';
}

spl_autoload_register(function (string $class): void {
    $file = ROOT . '/app/' . $class . '.php';
    if (is_file($file)) {
        require $file;
    }
});

Env::load(ROOT . '/.env');
date_default_timezone_set('UTC');
