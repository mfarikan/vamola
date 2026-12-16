type MailMessage = { to: string; subject: string; html: string; text: string };

export function isTransactionalEmailConfigured() {
  return !!process.env.RESEND_API_KEY && !!process.env.EMAIL_FROM && !!process.env.APP_BASE_URL;
}

export async function sendTransactionalEmail(message: MailMessage) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) throw new Error("EMAIL_PROVIDER_NOT_CONFIGURED");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [message.to], subject: message.subject, html: message.html, text: message.text })
  });
  if (!response.ok) throw new Error("EMAIL_DELIVERY_FAILED");
  return response.json() as Promise<{ id: string }>;
}

export function getApplicationBaseUrl() {
  const value = process.env.APP_BASE_URL;
  if (!value) throw new Error("APP_BASE_URL_NOT_CONFIGURED");
  const url = new URL(value);
  if (url.protocol !== "https:" && url.hostname !== "localhost") throw new Error("APP_BASE_URL_MUST_USE_HTTPS");
  return url.origin;
}
