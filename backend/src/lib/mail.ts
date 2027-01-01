import nodemailer, { type Transporter } from 'nodemailer';
import { Resting, steady } from './steady.js';

const settings = () => {
  const { SMTP_USER, SMTP_PASSWORD, SMTP_HOST, SMTP_PORT, EMAIL_FROM, APP_URL } = process.env;
  if (!SMTP_USER || !SMTP_PASSWORD || !APP_URL) return null;
  return {
    user: SMTP_USER,
    // Google shows app passwords in groups of four; the spaces are not part of them.
    pass: SMTP_PASSWORD.replace(/\s/g, ''),
    host: SMTP_HOST || 'smtp.gmail.com',
    port: Number(SMTP_PORT || 465),
    from: EMAIL_FROM || `KeyRush <${SMTP_USER}>`,
    // Links use this address, never one taken from the request, which a stranger could set.
    appUrl: APP_URL.replace(/\/+$/, ''),
  };
};

/** False until the mail settings are filled in. Without them nobody is offered a reset they cannot get. */
export const canSendMail = () => settings() !== null;

function connection() {
  const mail = settings();
  if (!mail) throw new Error('Mail is not configured');
  return {
    host: mail.host, port: mail.port, secure: mail.port === 465, requireTLS: mail.port === 587,
    auth: { user: mail.user, pass: mail.pass },
    connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 8000,
  };
}

const service = steady('The email service');
const detail = (error: unknown) => error as { code?: string; command?: string; responseCode?: number };
/** No connection, no login or "try later". An address that does not exist is not the service's fault. */
const isOutage = (error: unknown) => ['ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'EDNS', 'EAUTH', 'ECONNREFUSED', 'ECONNRESET'].includes(detail(error).code ?? '') || detail(error).responseCode === 421;
/** The email could not be sent because the service is down, whatever the address was. */
export const mailIsDown = (error: unknown) => error instanceof Resting || isOutage(error);
export const mailIsResting = service.resting;

/** A connection that broke before anything was sent is tried once more. Later than that, the email might arrive twice. */
async function twice(deliver: () => Promise<unknown>) {
  try {
    return await deliver();
  } catch (error) {
    if (detail(error).command !== 'CONN' || detail(error).code === 'ETIMEDOUT') throw error;
    await new Promise((done) => setTimeout(done, 500));
    return deliver();
  }
}

async function send(to: string, subject: string, text: string, html: string, { transport, headers }: { transport?: Pick<Transporter, 'sendMail'>; headers?: Record<string, string> } = {}) {
  const via = transport ?? nodemailer.createTransport(connection());
  await service.run(() => twice(() => via.sendMail({
    from: settings()?.from, to, subject, text, headers,
    html: `<div style="max-width:440px;margin:0 auto;padding:24px;font:16px/1.5 -apple-system,Segoe UI,Arial,sans-serif;color:#18181b">${html}</div>`,
  })), isOutage);
}

export async function sendResetEmail(to: string, token: string, minutes: number) {
  // After the #, so the token never reaches a server log.
  const link = `${settings()?.appUrl}/reset#${token}`;
  await send(to, 'Reset your KeyRush password',
    `Someone asked to reset the password for your KeyRush account.\n\nChoose a new password here:\n${link}\n\nThe link works once, for ${minutes} minutes. If this wasn't you, ignore this email. Your password stays the same.`,
    `<p style="margin:0 0 20px;font-size:20px;font-weight:700">Reset your password</p>
<p style="margin:0 0 20px">Someone asked to reset the password for your KeyRush account.</p>
<p style="margin:0 0 20px"><a href="${link}" style="display:inline-block;padding:12px 20px;border-radius:10px;background:#f5b800;color:#18181b;font-weight:600;text-decoration:none">Choose a new password</a></p>
<p style="margin:0;color:#71717a;font-size:14px">The link works once, for ${minutes} minutes. If this wasn’t you, ignore this email. Your password stays the same.</p>`);
}

export async function sendSignupCode(to: string, code: string, minutes: number) {
  await send(to, `${code} is your KeyRush code`,
    `Your KeyRush code is ${code}\n\nEnter it on the sign-up page to finish making your account. It works for ${minutes} minutes. Never share it with anyone.\n\nIf this wasn't you, ignore this email. No account will be made.`,
    `<p style="margin:0 0 20px;font-size:20px;font-weight:700">Finish making your account</p>
<p style="margin:0 0 12px">Enter this code on the KeyRush sign-up page:</p>
<p style="margin:0 0 20px;font-size:34px;font-weight:700;letter-spacing:6px">${code}</p>
<p style="margin:0;color:#71717a;font-size:14px">It works for ${minutes} minutes. Never share it with anyone. If this wasn’t you, ignore this email. No account will be made.</p>`);
}

/** Sends the streak reminders over a few shared connections, since there can be many at once. */
export function reminderMailer() {
  const transport = nodemailer.createTransport({ ...connection(), pool: true, maxConnections: 3 });
  const appUrl = settings()?.appUrl;
  return {
    close: () => transport.close(),
    async send(to: string, streak: number, offToken: string) {
      const off = `${appUrl}/reminder-off#${offToken}`;
      const days = `${streak} day streak`;
      await send(to, `Keep your ${days}`,
        `You haven't typed today yet. One short test keeps your ${days} going.\n\nType now:\n${appUrl}\n\nYou get this email because you turned on the streak reminder. Turn it off:\n${off}`,
        `<p style="margin:0 0 20px;font-size:20px;font-weight:700">Keep your ${days}</p>
<p style="margin:0 0 20px">You haven’t typed today yet. One short test keeps it going.</p>
<p style="margin:0 0 24px"><a href="${appUrl}" style="display:inline-block;padding:12px 20px;border-radius:10px;background:#f5b800;color:#18181b;font-weight:600;text-decoration:none">Type now</a></p>
<p style="margin:0;color:#71717a;font-size:14px">You get this email because you turned on the streak reminder. <a href="${off}" style="color:#71717a">Turn it off</a></p>`,
        { transport, headers: { 'List-Unsubscribe': `<${off}>` } });
    },
  };
}
