// Sends email through Resend using fetch, so standalone has no Trip Dialed
// mail dependency. Returns { sent: true } when accepted.
export async function sendEmail({ to, subject, html, text }, env = process.env) {
  const apiKey = String(env.RESEND_API_KEY || '').trim();
  const from = String(env.EMAIL_FROM || '').trim();
  if (!apiKey || !from || !to) return { sent: false };
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to, subject, html, text }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`EMAIL_SEND_FAILED_${res.status}`);
  return { sent: true };
}
