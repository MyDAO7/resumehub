<?php
// Draws a resume as a PDF with FPDF. One layout engine, four looks.
declare(strict_types=1);

final class ResumePdf extends FPDF
{
    private const LOOKS = [
        'classic' => ['font' => 'Times', 'accent' => '#16181b', 'upper' => true, 'center' => true, 'rule' => true],
        'modern' => ['font' => 'Helvetica', 'accent' => '#d84300', 'bar' => true],
        'minimal' => ['font' => 'Helvetica', 'accent' => '#5b5f66', 'quiet' => true],
        'student' => ['font' => 'Helvetica', 'accent' => '#16181b', 'band' => true, 'shaded' => true],
    ];
    private const INK = '#16181b';
    private const MUTE = '#5b5f66';
    private const PHOTO = 70; // photo size in points

    private array $L;
    private float $X;
    private float $W;

    /** Returns the PDF file contents as a string. */
    public static function render(array $r): string
    {
        $pdf = new self('P', 'pt', 'Letter');
        return $pdf->build($r);
    }

    public static function fileName(array $r): string
    {
        $base = trim((string) preg_replace('/[^\p{L}\p{N}]+/u', '-', $r['name'] ?? ''), '-');
        return ($base !== '' ? $base : 'My') . '-Resume.pdf';
    }

    public static function dateRange(string $start, string $end, bool $current = false): string
    {
        return implode(' – ', array_filter([$start, $current ? 'Present' : $end], fn($s) => $s !== ''));
    }

    // FPDF's built-in fonts use the Windows-1252 character set.
    private static function t(string $s): string
    {
        $out = @iconv('UTF-8', 'windows-1252//TRANSLIT//IGNORE', $s);
        return $out === false ? '' : $out;
    }

    private function color(string $hex, string $what = 'text'): void
    {
        [$r, $g, $b] = sscanf($hex, '#%02x%02x%02x');
        match ($what) {
            'fill' => $this->SetFillColor($r, $g, $b),
            'draw' => $this->SetDrawColor($r, $g, $b),
            default => $this->SetTextColor($r, $g, $b),
        };
    }

    private function font(bool $bold, float $size): void
    {
        $this->SetFont($this->L['font'], $bold ? 'B' : '', $size);
    }

    private function room(float $h): void
    {
        if ($this->GetY() + $h > $this->GetPageHeight() - 48) {
            $this->AddPage();
        }
    }

    private function writeText(float $x, float $w, float $lineH, string $s, string $align = 'L'): void
    {
        $this->SetX($x);
        $this->MultiCell($w, $lineH, self::t($s), 0, $align);
    }

    private function build(array $r): string
    {
        $this->L = self::LOOKS[$r['template'] ?? ''] ?? self::LOOKS['modern'];
        $L = $this->L;
        $this->SetMargins(54, 48, 54);
        $this->SetAutoPageBreak(true, 48);
        $this->SetTitle(($r['name'] ?: 'Resume') . ' – Resume', true);
        $this->SetAuthor($r['name'] ?: 'ResumeHub', true);
        $this->SetCreator('ResumeHub', true);
        $this->AddPage();
        $this->X = 54;
        $this->W = $this->GetPageWidth() - 108;
        $X = $this->X;
        $W = $this->W;
        $P = self::PHOTO;

        $contact = implode('  ·  ', array_filter([$r['email'], $r['phone'], $r['city'], ...$r['links']]));
        $photo = $this->photoFile($r['photo'] ?? '');
        $HW = $photo ? $W - $P - 16 : $W; // header text width

        // ---- header
        if (!empty($L['band'])) {
            $bandH = $photo ? 104 : 96;
            $this->color(self::INK, 'fill');
            $this->Rect(0, 0, $this->GetPageWidth(), $bandH, 'F');
            if ($photo) {
                $this->drawPhoto($photo, $X + $W - $P, ($bandH - $P) / 2);
            }
            $this->SetY(24);
            $this->color('#ffffff');
            $this->font(true, 22);
            $this->writeText($X, $HW, 26, $r['name'] ?: 'Your name');
            $this->color('#ff9a66');
            $this->font(false, 11);
            $this->writeText($X, $HW, 14, $r['targetRole']);
            $this->color('#d0d3d8');
            $this->font(false, 9);
            $this->writeText($X, $HW, 12, $contact);
            $this->SetY($bandH + 16);
        } else {
            $align = !empty($L['center']) && !$photo ? 'C' : 'L';
            $startY = $this->GetY();
            $indent = !empty($L['bar']) ? 12 : 0;
            $tx = $X + $indent + ($photo ? $P + 16 : 0);
            $tw = $HW - $indent;
            if ($photo) {
                $this->drawPhoto($photo, $X + $indent, $startY);
                $this->SetY($startY + 6);
            }
            $quiet = !empty($L['quiet']);
            $this->color(self::INK);
            $this->font(!$quiet, $quiet ? 24 : 22);
            $this->writeText($tx, $tw, 26, $r['name'] ?: 'Your name', $align);
            if ($r['targetRole'] !== '') {
                $this->color(!empty($L['bar']) ? $L['accent'] : ($quiet ? self::MUTE : self::INK));
                $this->font(!$quiet, 11.5);
                $this->writeText($tx, $tw, 15, $r['targetRole'], $align);
            }
            $this->color(self::MUTE);
            $this->font(false, 9.5);
            $this->Ln(3);
            $this->writeText($tx, $tw, 12, $contact, $align);
            if ($photo) {
                $this->SetY(max($this->GetY(), $startY + $P));
            }
            if (!empty($L['bar'])) {
                $this->color($L['accent'], 'fill');
                $this->Rect($X, $startY, 4, $this->GetY() - $startY, 'F');
            }
            if (!empty($L['rule'])) {
                $this->color(self::INK, 'draw');
                $this->SetLineWidth(1.5);
                $this->Line($X, $this->GetY() + 8, $X + $W, $this->GetY() + 8);
            }
            $this->SetY($this->GetY() + 14);
        }
        if ($photo) {
            @unlink($photo['file']);
        }

        // ---- sections (students and career changers lead with education)
        $order = in_array($r['level'], ['student', 'changer'], true)
            ? ['summary', 'education', 'projects', 'experience', 'skills', 'extras']
            : ['summary', 'experience', 'projects', 'education', 'skills', 'extras'];
        foreach ($order as $section) {
            $this->{'section' . ucfirst($section)}($r);
        }
        return $this->Output('S');
    }

    // ---- building blocks

    private function heading(string $title): void
    {
        $L = $this->L;
        $this->room(60);
        $this->Ln(10);
        $label = !empty($L['upper']) ? strtoupper($title) : $title;
        if (!empty($L['shaded'])) {
            $this->color('#eceef0', 'fill');
            $this->Rect($this->X, $this->GetY(), $this->W, 16, 'F');
            $this->color(self::INK);
            $this->font(true, 9.5);
            $this->SetXY($this->X + 6, $this->GetY());
            $this->Cell($this->W - 12, 16, self::t($label), 0, 1);
            $this->Ln(5);
        } else {
            $this->color($L['accent']);
            $this->font(empty($L['quiet']), !empty($L['bar']) ? 12 : 10.5);
            $this->writeText($this->X, $this->W, 14, $label);
            if (!empty($L['rule'])) {
                $this->color(self::INK, 'draw');
                $this->SetLineWidth(0.7);
                $this->Line($this->X, $this->GetY() + 1, $this->X + $this->W, $this->GetY() + 1);
            }
            $this->Ln(5);
        }
    }

    private function para(string $s, float $size = 10): void
    {
        $this->color(self::INK);
        $this->font(false, $size);
        $this->writeText($this->X, $this->W, $size + 3, $s);
    }

    private function lineWithDate(string $left, string $right, string $sub): void
    {
        $this->room(40);
        $y = $this->GetY();
        $dw = 130;
        $this->color(self::MUTE);
        $this->font(false, 9.5);
        $this->SetXY($this->X + $this->W - $dw, $y);
        $this->Cell($dw, 13, self::t($right), 0, 0, 'R');
        $this->SetY($y);
        $this->color(self::INK);
        $this->font(true, 10.5);
        $this->writeText($this->X, $this->W - $dw - 8, 13, $left);
        if ($sub !== '') {
            $this->color(self::MUTE);
            $this->font(false, 9.5);
            $this->writeText($this->X, $this->W - $dw - 8, 12, $sub);
        }
        $this->SetY(max($this->GetY(), $y + 13));
    }

    private function bullets(array $items): void
    {
        foreach ($items as $b) {
            $this->room(18);
            $y = $this->GetY() + 2;
            $this->color(self::INK);
            $this->font(false, 10);
            $this->SetXY($this->X + 4, $y);
            $this->Cell(10, 13, chr(149)); // bullet in Windows-1252
            $this->SetY($y);
            $this->writeText($this->X + 16, $this->W - 16, 13, $b);
        }
    }

    private static function join(array $parts, string $sep = '  ·  '): string
    {
        return implode($sep, array_filter($parts, fn($s) => $s !== '' && $s !== null));
    }

    private function sectionSummary(array $r): void
    {
        if ($r['summary'] !== '') {
            $this->heading('Summary');
            $this->para($r['summary']);
        }
    }

    private function sectionExperience(array $r): void
    {
        if (!$r['experience']) {
            return;
        }
        $this->heading('Experience');
        foreach ($r['experience'] as $e) {
            $this->lineWithDate(self::join([$e['title'], $e['company']], ', '), self::dateRange($e['start'], $e['end'], $e['current']), $e['location']);
            $this->bullets($e['bullets']);
            $this->Ln(6);
        }
    }

    private function sectionEducation(array $r): void
    {
        if (!$r['education']) {
            return;
        }
        $this->heading('Education');
        foreach ($r['education'] as $e) {
            $sub = self::join([$e['gpa'] !== '' ? 'GPA ' . $e['gpa'] : '', $e['details']]);
            $this->lineWithDate(self::join([$e['degree'], $e['school']], ', '), self::dateRange($e['start'], $e['end']), $sub);
            $this->Ln(4);
        }
    }

    private function sectionProjects(array $r): void
    {
        if (!$r['projects']) {
            return;
        }
        $this->heading('Projects');
        foreach ($r['projects'] as $p) {
            $this->lineWithDate(self::join([$p['name'], $p['role']], ', '), '', self::join([$p['tools'], $p['link']]));
            $this->bullets($p['bullets']);
            $this->Ln(6);
        }
    }

    private function sectionSkills(array $r): void
    {
        if (!$r['skills'] && !$r['languages']) {
            return;
        }
        $this->heading('Skills');
        if ($r['skills']) {
            $this->para(self::join($r['skills']));
        }
        if ($r['languages']) {
            $this->para('Languages: ' . implode(', ', $r['languages']));
        }
    }

    private function sectionExtras(array $r): void
    {
        $items = [...$r['certifications'], ...$r['awards']];
        if ($items) {
            $this->heading('Certifications & awards');
            $this->bullets($items);
        }
        if ($r['volunteer']) {
            $this->heading('Volunteering');
            $this->bullets($r['volunteer']);
        }
    }

    // ---- profile photo, drawn inside a circle

    private function photoFile(string $dataUri): ?array
    {
        if (!preg_match('#^data:image/(jpeg|png);base64,(.+)$#', $dataUri, $m)) {
            return null;
        }
        $bytes = base64_decode($m[2], true);
        if ($bytes === false || @getimagesizefromstring($bytes) === false) {
            return null;
        }
        $file = tempnam(sys_get_temp_dir(), 'rh-photo-');
        file_put_contents($file, $bytes);
        return ['file' => $file, 'type' => $m[1] === 'png' ? 'png' : 'jpg'];
    }

    private function drawPhoto(array $photo, float $x, float $y): void
    {
        $P = self::PHOTO;
        $k = $this->k;
        $r = $P / 2 * $k;
        $c = 0.5523 * $r;
        $cx = ($x + $P / 2) * $k;
        $cy = ($this->h - ($y + $P / 2)) * $k;
        $f = fn(float ...$n) => implode(' ', array_map(fn($v) => sprintf('%.2F', $v), $n));
        $this->_out('q ' . $f($cx + $r, $cy) . ' m '
            . $f($cx + $r, $cy + $c, $cx + $c, $cy + $r, $cx, $cy + $r) . ' c '
            . $f($cx - $c, $cy + $r, $cx - $r, $cy + $c, $cx - $r, $cy) . ' c '
            . $f($cx - $r, $cy - $c, $cx - $c, $cy - $r, $cx, $cy - $r) . ' c '
            . $f($cx + $c, $cy - $r, $cx + $r, $cy - $c, $cx + $r, $cy) . ' c W n');
        try {
            $this->Image($photo['file'], $x, $y, $P, $P, $photo['type']);
        } catch (Exception) {
            // unreadable image (for example an interlaced PNG): skip it
        } finally {
            $this->_out('Q');
        }
    }
}
