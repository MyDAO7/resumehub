<?php
// Front controller for the API: /api/anything is sent here (see .htaccess and router.php).
declare(strict_types=1);
require __DIR__ . '/../app/bootstrap.php';

// The route is what follows /api (or /api.php on hosts without URL rewriting).
$uri = parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH) ?: '';
$path = preg_match('#/api(?:\.php)?(/[^?]*)?$#', $uri, $m) ? ($m[1] ?? '/') : '/';
(new Api())->handle($_SERVER['REQUEST_METHOD'] ?? 'GET', $path);
