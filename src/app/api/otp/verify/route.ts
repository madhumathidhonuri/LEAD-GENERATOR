import { NextResponse } from "next/server";
import { z } from "zod";
import { normalizeIndianPhone } from "@/lib/otp/core";
import { verifyOtp, OtpError } from "@/lib/otp/service";
import { checkRateLimitStrict, clientIp } from "@/lib/rate-limit";
import { logEvent } from "@/lib/log";

const bodySchema = z.object({
  phone: z.string().trim().min(10).max(20),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit code"),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input." },
      { status: 422 },
    );
  }

  const phone = normalizeIndianPhone(parsed.data.phone);
  if (!phone) {
    return NextResponse.json(
      { error: "Enter a valid 10-digit Indian mobile number." },
      { status: 422 },
    );
  }

  const ip = clientIp(request);

  // Fail closed on limiter errors (verify attempts are brute-force sensitive).
  try {
    const limit = await checkRateLimitStrict(`otp:verify:ip:${ip}`, 30, 600);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many attempts. Please try again later." },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
      );
    }
  } catch (err) {
    logEvent("error", "otp.verify_rate_limit_error", { error: String(err) });
    return NextResponse.json({ error: "Service unavailable. Please try again." }, { status: 503 });
  }

  try {
    const token = await verifyOtp(parsed.data.phone, parsed.data.code);
    return NextResponse.json({ ok: true, verificationToken: token });
  } catch (err) {
    if (err instanceof OtpError) {
      const status = err.code === "invalid_phone" ? 422 : 400;
      return NextResponse.json({ error: err.message, code: err.code }, { status });
    }
    logEvent("error", "otp.verify_failed", { error: String(err) });
    return NextResponse.json({ error: "Verification failed." }, { status: 500 });
  }
}
