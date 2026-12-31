import nodemailer from 'nodemailer';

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

async function send(to: string, subject: string, text: string, html: string) {
  const mail = settings();
  if (!mail) throw new Error('Mail is not configured');
  const transport = nodemailer.createTransport({
    host: mail.host, port: mail.port, secure: mail.port === 465, requireTLS: mail.port === 587,
    auth: { user: mail.user, pass: mail.pass },
    connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 8000,
  });
  await transport.sendMail({
    from: mail.from, to, subject, text,
    html: `<div style="max-width:440px;margin:0 auto;padding:24px;font:16px/1.5 -apple-system,Segoe UI,Arial,sans-serif;color:#18181b">${html}</div>`,
  });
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
