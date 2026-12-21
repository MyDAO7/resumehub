<?php
// End-to-end tests for the API. Starts PHP's built-in server and talks to it over HTTP.
//
//   php tests/api_test.php                      uses a throwaway SQLite database
//   TEST_DATABASE_URL=postgres://user:pass@localhost:5432/resumehub_test php tests/api_test.php
//   TEST_DATABASE_URL=mysql://user:pass@localhost:3306/resumehub_test php tests/api_test.php
declare(strict_types=1);

require __DIR__ . '/../app/bootstrap.php';

$tmp = sys_get_temp_dir() . '/rh-test-' . bin2hex(random_bytes(4));
mkdir($tmp);
$env = ['DATA_DIR' => $tmp, 'SMTP_HOST' => '', 'ANTHROPIC_API_KEY' => '', 'EMAILS_PER_RESUME_PER_DAY' => '2', 'SITE_URL' => ''];
if ($url = getenv('TEST_DATABASE_URL')) {
    $env += ['DATABASE_URL' => $url];
} else {
    $env += ['DATABASE_URL' => '', 'DB_DRIVER' => 'sqlite', 'DB_NAME' => "$tmp/test.sqlite"];
}
foreach ($env as $k => $v) {
    putenv("$k=$v");
    Env::set($k, $v);
}
$db = Database::fromEnv();
$db->migrate();
echo "Testing with {$db->driver}\n";

$port = random_int(20000, 40000);
$cmd = sprintf('%s -S 127.0.0.1:%d -t %s %s', escapeshellarg(PHP_BINARY), $port, escapeshellarg(ROOT . '/public'), escapeshellarg(ROOT . '/router.php'));
$server = proc_open($cmd, [['pipe', 'r'], ['file', "$tmp/server.log", 'a'], ['file', "$tmp/server.log", 'a']], $pipes, ROOT, array_merge(getenv(), $env));
$base = "http://127.0.0.1:$port";
for ($i = 0; $i < 50 && !@fsockopen('127.0.0.1', $port); $i++) {
    usleep(100000);
}

function req(string $method, string $path, ?string $body = null, array $headers = []): array
{
    global $base;
    $ch = curl_init($base . $path);
    $h = [];
    foreach ($headers + ['Content-Type' => 'application/json'] as $k => $v) {
        $h[] = "$k: $v";
    }
    curl_setopt_array($ch, [CURLOPT_CUSTOMREQUEST => $method, CURLOPT_RETURNTRANSFER => true, CURLOPT_HTTPHEADER => $h, CURLOPT_HEADER => true]);
    if ($body !== null) {
        curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
    }
    $raw = curl_exec($ch);
    $status = curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    $hsize = curl_getinfo($ch, CURLINFO_HEADER_SIZE);
    return ['status' => $status, 'headers' => strtolower(substr($raw, 0, $hsize)), 'body' => substr($raw, $hsize), 'json' => json_decode(substr($raw, $hsize), true)];
}

$failures = 0;
function check(bool $ok, string $what): void
{
    global $failures;
    echo ($ok ? '  ok   ' : '  FAIL ') . $what . "\n";
    $failures += $ok ? 0 : 1;
}

$sample = [
    'template' => 'modern', 'level' => 'student', 'name' => 'Ayesha Khan', 'targetRole' => 'Junior Developer', 'email' => 'ayesha@example.com',
    'city' => 'Lahore', 'summary' => 'Computer science student who builds web apps — café-tested.',
    'experience' => [['title' => 'Intern', 'company' => 'Brightpath', 'start' => 'Jun 2026', 'end' => 'Aug 2026', 'bullets' => ['Built a dashboard used by 5,000 people']]],
    'education' => [['degree' => 'BS Computer Science', 'school' => 'FAST NUCES', 'end' => '2027', 'gpa' => '3.6']],
    'projects' => [['name' => 'ResumeHub', 'tools' => 'PHP, MySQL', 'bullets' => ['Guided resume builder']]],
    'skills' => ['PHP', 'JavaScript', 'SQL'], 'languages' => ['English', 'Urdu'], 'evil' => '<script>',
];

try {
    echo "health\n";
    $r = req('GET', '/api/health');
    check($r['status'] === 200 && $r['json']['ok'] === true && $r['json']['db'] === 'ok', 'health is ok');
    check($r['json']['mail'] === 'test' && $r['json']['chat'] === 'basic', 'test mail mode, basic chat');
    check(str_contains($r['headers'], 'x-content-type-options: nosniff'), 'security headers');

    echo "create, read, update, pdf, email, delete\n";
    $r = req('POST', '/api/resumes', json_encode(['resume' => $sample]));
    check($r['status'] === 201, 'create returns 201');
    ['id' => $id, 'token' => $token] = $r['json'];
    check($r['json']['resume']['name'] === 'Ayesha Khan' && !isset($r['json']['resume']['evil']), 'unknown fields dropped');
    $h = ['X-Edit-Token' => $token];

    check(req('GET', "/api/resumes/$id")['status'] === 404, 'no token, no access');
    check(req('GET', "/api/resumes/$id", null, ['X-Edit-Token' => 'wrong'])['status'] === 404, 'wrong token, no access');

    $r = req('PUT', "/api/resumes/$id", json_encode(['resume' => ['summary' => 'Updated'] + $sample]), $h);
    check($r['status'] === 200, 'update returns 200');
    $r = req('GET', "/api/resumes/$id", null, $h);
    check($r['json']['resume']['summary'] === 'Updated', 'update saved');
    check((bool) preg_match('/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/', $r['json']['updatedAt']), 'updatedAt is ISO time');

    $row = $db->pdo->query("SELECT name, target_role FROM resumes WHERE id = '$id'")->fetch();
    check($row == ['name' => 'Ayesha Khan', 'target_role' => 'Junior Developer'], 'name and role columns filled');

    foreach (['modern', 'classic', 'minimal', 'student'] as $tpl) {
        req('PUT', "/api/resumes/$id", json_encode(['resume' => ['template' => $tpl] + $sample]), $h);
        $r = req('GET', "/api/resumes/$id/pdf", null, $h);
        check($r['status'] === 200 && str_contains($r['headers'], 'content-type: application/pdf') && str_starts_with($r['body'], '%PDF'), "pdf ($tpl)");
        file_put_contents("$tmp/$tpl.pdf", $r['body']);
    }
    check(str_contains($r['headers'], 'ayesha-khan-resume.pdf'), 'pdf file name');

    // a profile photo (small PNG made with GD when available)
    if (function_exists('imagecreatetruecolor')) {
        $im = imagecreatetruecolor(60, 60);
        imagefill($im, 0, 0, imagecolorallocate($im, 20, 48, 90));
        ob_start();
        imagepng($im);
        $photo = 'data:image/png;base64,' . base64_encode((string) ob_get_clean());
        req('PUT', "/api/resumes/$id", json_encode(['resume' => ['photo' => $photo, 'template' => 'student'] + $sample]), $h);
        $r = req('GET', "/api/resumes/$id/pdf", null, $h);
        check($r['status'] === 200 && str_contains($r['body'], '/Subtype /Image'), 'pdf with photo');
        file_put_contents("$tmp/photo.pdf", $r['body']);
    }

    $r = req('POST', "/api/resumes/$id/email", json_encode(['to' => 'not-an-email']), $h);
    check($r['status'] === 400, 'bad email address rejected');
    $r = req('POST', "/api/resumes/$id/email", '{}', $h);
    check($r['status'] === 200 && $r['json']['mode'] === 'test', 'email sent in test mode');
    check($db->emailsSince($id, new DateTimeImmutable('@0')) === 1, 'email logged in database');
    $files = glob("$tmp/outbox/*.eml");
    check(count($files) === 1, 'email saved to outbox');
    $eml = (string) file_get_contents($files[0] ?? '/dev/null');
    check(str_contains($eml, 'To: ayesha@example.com') && str_contains($eml, 'Ayesha-Khan-Resume.pdf'), 'email has recipient and PDF attachment');

    echo "email limit per resume\n";
    check(req('POST', "/api/resumes/$id/email", '{}', $h)['status'] === 200, 'second email ok');
    check(req('POST', "/api/resumes/$id/email", '{}', $h)['status'] === 429, 'third email blocked (limit 2 a day)');

    $r = req('DELETE', "/api/resumes/$id", null, $h);
    check($r['status'] === 204, 'delete returns 204');
    check(req('GET', "/api/resumes/$id", null, $h)['status'] === 404, 'deleted resume is gone');

    echo "bad input\n";
    check(req('GET', '/api/resumes/..%2f..%2fetc%2fpasswd', null, ['X-Edit-Token' => 'x'])['status'] === 404, 'path tricks rejected');
    check(req('POST', '/api/resumes', '{bad')['status'] === 400, 'bad JSON rejected');
    check(req('POST', '/api/resumes', json_encode(['resume' => ['summary' => str_repeat('x', 700000)]]))['status'] === 413, 'huge body rejected');
    check(req('GET', '/api/nope')['status'] === 404, 'unknown route is 404');
    check(req('POST', '/api/chat', json_encode(['messages' => [['role' => 'user', 'content' => 'hi']]]))['status'] === 503, 'chat without API key is 503');

    echo "website\n";
    $r = req('GET', '/');
    check($r['status'] === 200 && str_contains($r['body'], '<html'), 'home page served');
    check(req('GET', '/builder')['status'] === 200, '/builder serves builder.html');
    check(req('GET', '/style.css')['status'] === 200, 'css served');

    echo "chat history cleaning\n";
    $m = ChatAssistant::cleanMessages([['role' => 'assistant', 'content' => 'hello'], ['role' => 'user', 'content' => 'a'], ['role' => 'user', 'content' => 'b']]);
    check($m === [['role' => 'user', 'content' => "a\n\nb"]], 'merges turns, drops leading assistant');
    check(ChatAssistant::cleanMessages([['role' => 'user', 'content' => 'q'], ['role' => 'assistant', 'content' => 'x']]) === null, 'must end with a question');
} finally {
    proc_terminate($server);
    if ($failures) {
        echo "\nServer log:\n" . @file_get_contents("$tmp/server.log");
    }
    if (!getenv('KEEP_TEST_FILES')) {
        exec('rm -rf ' . escapeshellarg($tmp));
    } else {
        echo "Test files kept in $tmp\n";
    }
}

echo $failures ? "\n$failures test(s) failed\n" : "\nAll tests passed\n";
exit($failures ? 1 : 0);
