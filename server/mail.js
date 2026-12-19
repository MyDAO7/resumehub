// Sends the resume PDF by email.
// With SMTP settings in the environment it sends for real (Gmail, Outlook, SendGrid, Brevo, Resend SMTP...).
// Without them it runs in test mode and writes each email as an .eml file to DATA_DIR/outbox.
import nodemailer from 'nodemailer';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function createMailer(env, dataDir) {
  const live = Boolean(env.SMTP_HOST);
  const transport = live
    ? nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: Number(env.SMTP_PORT || 587),
        secure: env.SMTP_SECURE === 'true' || Number(env.SMTP_PORT) === 465,
        auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined
      })
    : nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'unix' });
  const from = env.MAIL_FROM || 'ResumeHub <no-reply@resumehub.local>';
  const outbox = path.join(dataDir, 'outbox');

  return {
    live,
    async verify() { if (live) await transport.verify(); },
    async sendResume({ to, resume, pdf, siteUrl }) {
      const first = (resume.name || '').split(/\s+/)[0] || 'there';
      const fileName = `${(resume.name || 'My').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'My'}-Resume.pdf`;
      const role = resume.targetRole ? ` for ${resume.targetRole} roles` : '';
      const tips = [
        'Open the PDF and read it once out loud to catch typos.',
        'Tailor your summary and skills to each job ad before you apply.',
        'Run it through the ATS checker on ResumeHub with the job description.',
        `Save it with a clear name, such as ${fileName}.`
      ];
      const text = `Hi ${first},\n\nYour resume${role} is attached as ${fileName}.\n\nBefore you apply:\n${tips.map(t => '- ' + t).join('\n')}\n\nEdit it any time: ${siteUrl}\n\nGood luck!\nResumeHub`;
      const html = `<!doctype html><html><body style="margin:0;background:#e9eaec;font-family:Helvetica,Arial,sans-serif;color:#16181b">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 12px"><tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden">
      <tr><td style="background:#16181b;padding:22px 28px;color:#ffffff;font-size:20px;font-weight:bold">ResumeHub</td></tr>
      <tr><td style="padding:28px">
        <p style="font-size:18px;margin:0 0 12px">Hi ${esc(first)},</p>
        <p style="font-size:15px;line-height:1.6;margin:0 0 18px">Your resume${esc(role)} is attached to this email as <b>${esc(fileName)}</b>.</p>
        <p style="font-size:15px;font-weight:bold;margin:0 0 8px">Before you apply</p>
        <ul style="font-size:15px;line-height:1.6;padding-left:20px;margin:0 0 22px">${tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
        <a href="${esc(siteUrl)}" style="display:inline-block;background:#ff4f00;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:bold">Edit my resume</a>
        <p style="font-size:13px;color:#5b5f66;margin:24px 0 0">You received this because someone entered this address on ResumeHub and asked for a copy of their resume. If that wasn't you, ignore this email.</p>
      </td></tr>
    </table>
  </td></tr></table></body></html>`;

      const info = await transport.sendMail({
        from, to, subject: `Your resume${role} is ready`, text, html,
        attachments: [{ filename: fileName, content: pdf, contentType: 'application/pdf' }]
      });
      if (!live) {
        await mkdir(outbox, { recursive: true });
        const f = path.join(outbox, `${Date.now()}-${to.replace(/[^a-z0-9@.]/gi, '_')}.eml`);
        await writeFile(f, info.message);
        return { live, file: f };
      }
      return { live, messageId: info.messageId };
    }
  };
}
