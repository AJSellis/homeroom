import { env, hasEmail, showDevCodes } from '@/lib/env';

/** Test mode only: emails kept in memory so /dev/mail can show them. */
const g = globalThis as unknown as { __hrMail?: { to: string; subject: string; text: string; at: string }[] };
export function devMailbox() {
  return showDevCodes() ? (g.__hrMail ?? []) : [];
}
import { log } from '@/lib/log';

/**
 * Send an email through Resend. Without RESEND_API_KEY the message is logged
 * (and sign-in codes are shown on screen in development), so local work
 * never needs a mail provider.
 */
export async function sendEmail(to: string, subject: string, text: string, html?: string): Promise<boolean> {
  if (!hasEmail()) {
    log.info('email.skipped', { to, subject });
    if (showDevCodes()) {
      g.__hrMail = [{ to, subject, text, at: new Date().toISOString() }, ...(g.__hrMail ?? [])].slice(0, 50);
    }
    return true;
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.EMAIL_FROM, to, subject, text, html: html ?? wrapHtml(text) }),
  });
  if (!res.ok) {
    log.error('email.failed', { to, subject, status: res.status });
    return false;
  }
  return true;
}

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

function wrapHtml(text: string): string {
  const body = escape(text)
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 14px">${p.replace(/\n/g, '<br>').replace(/(https?:\/\/\S+)/g, '<a href="$1" style="color:#AE1D27">$1</a>')}</p>`)
    .join('');
  return `<div style="background:#F5F5F5;padding:24px 0;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#2A2A2A">
<div style="max-width:520px;margin:0 auto;background:#fff;border:1px solid #D9D9D9;border-radius:8px;overflow:hidden">
<div style="background:#151515;border-bottom:4px solid #AE1D27;padding:14px 22px;color:#fff;font:700 20px Georgia,serif">Homeroom</div>
<div style="padding:22px;font-size:15px;line-height:1.55">${body}</div></div></div>`;
}

export function codeEmail(code: string) {
  return {
    subject: `${code} is your Homeroom code`,
    text: `Your Homeroom code is ${code}\n\nIt works for 10 minutes. If you didn't ask for it, you can ignore this email.`,
  };
}
