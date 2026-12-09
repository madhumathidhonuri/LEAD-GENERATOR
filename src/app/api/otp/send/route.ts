import { NextResponse } from "next/server";
import { z } from "zod";
import { normalizeIndianPhone } from "@/lib/otp/core";
import { sendOtp, OtpError } from "@/lib/otp/service";
import { checkRateLimitStrict, clientIp } from "@/lib/rate-limit";
import { logEvent } from "@/lib/log";

const bodySchema = z.object({
  phone: z.string().trim().min(10).max(20),
  turnstileToken: z.string().optional(),
});

/** Optional Cloudflare Turnstile check — enforced only when configured. */
async function verifyTurnstile(token: string | undefined, ip: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return true; // not configured → skip
  if (!token) return false;

  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ secret, response: token, remoteip: ip }),
  });
  const data = (await res.json()) as { success?: boolean };
  return data.success === true;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid phone number." }, { status: 422 });
  }

  const phone = normalizeIndianPhone(parsed.data.phone);
  if (!phone) {
    return NextResponse.json(
      { error: "Enter a valid 10-digit Indian mobile number." },
      { status: 422 },
    );
  }

  const ip = clientIp(request);

  // FAIL CLOSED: any rate-limiter error rejects the request.
  try {
    const perPhone = await checkRateLimitStrict(`otp:send:phone:${phone}`, 5, 3600);
    if (!perPhone.allowed) {
      return NextResponse.json(
        { error: "Too many codes requested. Please try again later." },
        { status: 429, headers: { "Retry-After": String(perPhone.retryAfterSeconds) } },
      );
    }
    const perIp = await checkRateLimitStrict(`otp:send:ip:${ip}`, 20, 600);
    if (!perIp.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please try again later." },
        { status: 429, headers: { "Retry-After": String(perIp.retryAfterSeconds) } },
      );
    }
  } catch (err) {
    logEvent("error", "otp.send_rate_limit_error", { error: String(err) });
    return NextResponse.json({ error: "Service unavailable. Please try again." }, { status: 503 });
  }

  const human = await verifyTurnstile(parsed.data.turnstileToken, ip).catch(() => false);
  if (!human) {
    return NextResponse.json({ error: "Verification failed. Please try again." }, { status: 403 });
  }

  try {
    await sendOtp(parsed.data.phone, ip);
  } catch (err) {
    if (err instanceof OtpError) {
      const status = err.code === "cooldown" ? 429 : err.code === "invalid_phone" ? 422 : 502;
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status, headers: err.retryAfter ? { "Retry-After": String(err.retryAfter) } : {} },
      );
    }
    logEvent("error", "otp.send_failed", { error: String(err) });
    return NextResponse.json({ error: "Could not send the code." }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
