import "server-only";
import { clerkClient } from "@clerk/nextjs/server";

// Emails the owner when a new user opens the app for the first time (their
// first inventory is created). Uses Resend's HTTP API; does nothing unless
// RESEND_API_KEY and SIGNUP_ALERT_EMAIL are set. Never throws: a failed
// alert must not affect the new user.
export async function sendSignupAlert(userId: string): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.SIGNUP_ALERT_EMAIL;
  if (!apiKey || !to) return;
  try {
    let email = "(unknown email)";
    try {
      const user = await (await clerkClient()).users.getUser(userId);
      email = user.primaryEmailAddress?.emailAddress ?? user.emailAddresses[0]?.emailAddress ?? email;
    } catch {
      // Still send the alert without the email.
    }
    const when = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Singapore",
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date());
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.SIGNUP_ALERT_FROM || "Vaulted Intl <onboarding@resend.dev>",
        to: [to],
        subject: `New sign-up: ${email}`,
        text: `A new user just joined Vaulted Intl.\n\nEmail: ${email}\nTime: ${when} (Singapore)\n`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) console.error("signup alert failed", res.status, (await res.text()).slice(0, 300));
  } catch (err) {
    console.error("signup alert failed", err);
  }
}
