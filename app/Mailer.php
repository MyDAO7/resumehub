<?php
// Sends the resume PDF by email with PHPMailer.
// With SMTP settings in .env it sends for real (Gmail, Outlook, Brevo, SendGrid...).
// Without them it runs in test mode and saves each email as an .eml file in data/outbox.
declare(strict_types=1);

use PHPMailer\PHPMailer\PHPMailer;

final class Mailer
{
    public readonly bool $live;
    private string $outbox;

    public function __construct(string $dataDir)
    {
        $this->live = Env::get('SMTP_HOST') !== '';
        $this->outbox = $dataDir . '/outbox';
    }

    private static function esc(string $s): string
    {
        return htmlspecialchars($s, ENT_QUOTES, 'UTF-8');
    }

    /** Returns ['live' => bool, 'file' => path of the saved .eml in test mode]. */
    public function sendResume(string $to, array $resume, string $pdf, string $siteUrl): array
    {
        $first = explode(' ', trim($resume['name']))[0] ?: 'there';
        $fileName = ResumePdf::fileName($resume);
        $role = $resume['targetRole'] !== '' ? " for {$resume['targetRole']} roles" : '';
        $tips = [
            'Open the PDF and read it once out loud to catch typos.',
            'Tailor your summary and skills to each job ad before you apply.',
            'Run it through the ATS checker on ResumeHub with the job description.',
            "Save it with a clear name, such as $fileName.",
        ];
        $text = "Hi $first,\n\nYour resume$role is attached as $fileName.\n\nBefore you apply:\n- "
            . implode("\n- ", $tips) . "\n\nEdit it any time: $siteUrl\n\nGood luck!\nResumeHub";
        $li = implode('', array_map(fn($t) => '<li>' . self::esc($t) . '</li>', $tips));
        $html = '<!doctype html><html><body style="margin:0;background:#e9eaec;font-family:Helvetica,Arial,sans-serif;color:#16181b">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 12px"><tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden">
      <tr><td style="background:#14305a;padding:22px 28px;color:#ffffff;font-size:20px;font-weight:bold">ResumeHub</td></tr>
      <tr><td style="padding:28px">
        <p style="font-size:18px;margin:0 0 12px">Hi ' . self::esc($first) . ',</p>
        <p style="font-size:15px;line-height:1.6;margin:0 0 18px">Your resume' . self::esc($role) . ' is attached to this email as <b>' . self::esc($fileName) . '</b>.</p>
        <p style="font-size:15px;font-weight:bold;margin:0 0 8px">Before you apply</p>
        <ul style="font-size:15px;line-height:1.6;padding-left:20px;margin:0 0 22px">' . $li . '</ul>
        <a href="' . self::esc($siteUrl) . '" style="display:inline-block;background:#14305a;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:bold">Edit my resume</a>
        <p style="font-size:13px;color:#5b5f66;margin:24px 0 0">You received this because someone entered this address on ResumeHub and asked for a copy of their resume. If that wasn\'t you, ignore this email.</p>
      </td></tr>
    </table>
  </td></tr></table></body></html>';

        $mail = new PHPMailer(true);
        $mail->CharSet = PHPMailer::CHARSET_UTF8;
        [$fromName, $fromAddr] = self::parseFrom(Env::get('MAIL_FROM', 'ResumeHub <no-reply@resumehub.local>'));
        $mail->setFrom($fromAddr, $fromName, false);
        $mail->addAddress($to);
        $mail->Subject = "Your resume$role is ready";
        $mail->isHTML(true);
        $mail->Body = $html;
        $mail->AltBody = $text;
        $mail->addStringAttachment($pdf, $fileName, PHPMailer::ENCODING_BASE64, 'application/pdf');

        if (!$this->live) {
            $mail->preSend();
            if (!is_dir($this->outbox)) {
                mkdir($this->outbox, 0775, true);
            }
            $file = sprintf('%s/%d-%s.eml', $this->outbox, (int) (microtime(true) * 1000), preg_replace('/[^a-z0-9@.]/i', '_', $to));
            file_put_contents($file, $mail->getSentMIMEMessage());
            return ['live' => false, 'file' => $file];
        }

        $port = Env::int('SMTP_PORT', 587);
        $mail->isSMTP();
        $mail->Host = Env::get('SMTP_HOST');
        $mail->Port = $port;
        $mail->SMTPSecure = Env::bool('SMTP_SECURE') || $port === 465 ? PHPMailer::ENCRYPTION_SMTPS : PHPMailer::ENCRYPTION_STARTTLS;
        if (Env::get('SMTP_USER') !== '') {
            $mail->SMTPAuth = true;
            $mail->Username = Env::get('SMTP_USER');
            $mail->Password = Env::get('SMTP_PASS');
        }
        $mail->Timeout = 20;
        $mail->send();
        return ['live' => true, 'file' => null];
    }

    /** "Name <a@b.c>" -> ['Name', 'a@b.c'] */
    private static function parseFrom(string $from): array
    {
        if (preg_match('/^\s*"?([^"<]*)"?\s*<([^>]+)>\s*$/', $from, $m)) {
            return [trim($m[1]), trim($m[2])];
        }
        return ['ResumeHub', trim($from)];
    }
}
