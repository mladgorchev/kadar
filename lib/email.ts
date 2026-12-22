/**
 * Emails sent by the app itself (viewing requests to the agency), through Resend. Off until RESEND_API_KEY
 * and EMAIL_FROM (an address on a domain verified in Resend, e.g. "Огледом <zayavki@ogledom.bg>") are set.
 */
export function emailOn(): boolean {
  return !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

export async function sendEmail(m: { to: string[]; subject: string; text: string; replyTo?: string }): Promise<void> {
  if (!emailOn() || !m.to.length) return;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to: m.to, subject: m.subject, text: m.text, ...(m.replyTo ? { reply_to: m.replyTo } : {}) }),
  });
  if (!res.ok) throw new Error(`Email: ${res.status} ${(await res.text()).slice(0, 200)}`);
}
