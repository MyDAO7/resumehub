<?php
// Router for PHP's built-in web server (for running on your own computer):
//   php -S localhost:8000 -t public router.php
declare(strict_types=1);

$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$public = __DIR__ . '/public';

if ($path === '/api' || str_starts_with($path, '/api/')) {
    require $public . '/api.php';
    return true;
}
// /builder -> builder.html
if (!str_contains(basename($path), '.') && is_file($public . rtrim($path, '/') . '.html')) {
    header('Content-Type: text/html; charset=utf-8');
    readfile($public . rtrim($path, '/') . '.html');
    return true;
}
return false; // let the built-in server send the file (index.html, css, js...)
