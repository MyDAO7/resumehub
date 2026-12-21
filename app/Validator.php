<?php
// Cleans and limits resume data coming from the browser.
// Anything unknown is dropped; strings are trimmed and capped.
declare(strict_types=1);

final class Validator
{
    public const TEMPLATES = ['classic', 'modern', 'minimal', 'student'];
    public const LEVELS = ['student', 'early', 'experienced', 'changer'];
    public const MAX_PHOTO = 400000; // characters of base64 (about 300 KB)

    public static function isEmail(mixed $v): bool
    {
        return is_string($v) && strlen($v) <= 254
            && (bool) preg_match('/^[^\s@<>()\[\],;:"]+@[^\s@<>()\[\],;:"]+\.[a-z]{2,}$/i', trim($v));
    }

    private static function str(mixed $v, int $max = 200): string
    {
        if (!is_string($v)) {
            return '';
        }
        $v = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]/', '', $v) ?? '';
        if (!mb_check_encoding($v, 'UTF-8')) {
            $v = mb_convert_encoding($v, 'UTF-8', 'UTF-8');
        }
        return mb_substr(trim($v), 0, $max);
    }

    private static function list(mixed $v, int $max, callable $fn): array
    {
        if (!is_array($v) || !array_is_list($v)) {
            return [];
        }
        return array_values(array_filter(array_map($fn, array_slice($v, 0, $max)), fn($x) => $x !== null && $x !== ''));
    }

    private static function lines(mixed $v, int $maxItems, int $maxLen): array
    {
        return self::list($v, $maxItems, fn($x) => self::str($x, $maxLen));
    }

    private static function photo(mixed $v): string
    {
        return is_string($v) && strlen($v) <= self::MAX_PHOTO
            && preg_match('#^data:image/(jpeg|png);base64,[A-Za-z0-9+/]+=*$#', $v) ? $v : '';
    }

    private static function obj(mixed $e): ?array
    {
        return is_array($e) && !array_is_list($e) ? $e : null;
    }

    public static function resume(mixed $input): array
    {
        $r = is_array($input) ? $input : [];
        return [
            'template' => in_array($r['template'] ?? null, self::TEMPLATES, true) ? $r['template'] : 'modern',
            'level' => in_array($r['level'] ?? null, self::LEVELS, true) ? $r['level'] : '',
            'targetRole' => self::str($r['targetRole'] ?? null, 120),
            'name' => self::str($r['name'] ?? null, 120),
            'email' => self::str($r['email'] ?? null, 254),
            'phone' => self::str($r['phone'] ?? null, 40),
            'city' => self::str($r['city'] ?? null, 120),
            'links' => self::lines($r['links'] ?? null, 4, 200),
            'photo' => self::photo($r['photo'] ?? null),
            'summary' => self::str($r['summary'] ?? null, 1200),
            'education' => self::list($r['education'] ?? null, 6, function ($e) {
                if (!($e = self::obj($e))) {
                    return null;
                }
                $o = [
                    'degree' => self::str($e['degree'] ?? null, 160), 'school' => self::str($e['school'] ?? null, 160),
                    'start' => self::str($e['start'] ?? null, 30), 'end' => self::str($e['end'] ?? null, 30),
                    'gpa' => self::str($e['gpa'] ?? null, 20), 'details' => self::str($e['details'] ?? null, 400),
                ];
                return $o['degree'] !== '' || $o['school'] !== '' ? $o : null;
            }),
            'experience' => self::list($r['experience'] ?? null, 10, function ($e) {
                if (!($e = self::obj($e))) {
                    return null;
                }
                $o = [
                    'title' => self::str($e['title'] ?? null, 160), 'company' => self::str($e['company'] ?? null, 160),
                    'location' => self::str($e['location'] ?? null, 120),
                    'start' => self::str($e['start'] ?? null, 30), 'end' => self::str($e['end'] ?? null, 30),
                    'current' => ($e['current'] ?? null) === true,
                    'bullets' => self::lines($e['bullets'] ?? null, 8, 300),
                ];
                return $o['title'] !== '' || $o['company'] !== '' ? $o : null;
            }),
            'projects' => self::list($r['projects'] ?? null, 8, function ($p) {
                if (!($p = self::obj($p))) {
                    return null;
                }
                $o = [
                    'name' => self::str($p['name'] ?? null, 160), 'role' => self::str($p['role'] ?? null, 120),
                    'tools' => self::str($p['tools'] ?? null, 200), 'link' => self::str($p['link'] ?? null, 200),
                    'bullets' => self::lines($p['bullets'] ?? null, 5, 300),
                ];
                return $o['name'] !== '' ? $o : null;
            }),
            'skills' => self::lines($r['skills'] ?? null, 40, 60),
            'languages' => self::lines($r['languages'] ?? null, 10, 60),
            'certifications' => self::lines($r['certifications'] ?? null, 12, 200),
            'awards' => self::lines($r['awards'] ?? null, 12, 200),
            'volunteer' => self::lines($r['volunteer'] ?? null, 8, 300),
            'step' => is_int($r['step'] ?? null) && $r['step'] >= 0 && $r['step'] < 100 ? $r['step'] : 0,
        ];
    }
}
