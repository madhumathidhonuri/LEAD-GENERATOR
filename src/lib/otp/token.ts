/**
 * Signed verification token: proves a phone completed OTP verification.
 * Format: base64url(payload).base64url(hmacSHA256)
 * payload = { p: normalizedPhone, e: expiryEpochSeconds }
 */
import { createHmac, timingSafeEqual } from "node:crypto";

const TOKEN_TTL_SECONDS = 30 * 60; // usable for 30 min after verification

function secret(): string {
  const s = process.env.OTP_TOKEN_SECRET ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!s) throw new Error("Missing OTP_TOKEN_SECRET / SUPABASE_SERVICE_ROLE_KEY");
  return s;
}

function sign(data: string): string {
  return createHmac("sha256", secret()).update(data).digest("base64url");
}

export function createVerificationToken(phone: string): string {
  const payload = Buffer.from(
    JSON.stringify({ p: phone, e: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS }),
  ).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function verifyToken(token: string): { phone: string } | null {
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;

  const expected = sign(payload);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (typeof data.p !== "string" || typeof data.e !== "number") return null;
    if (data.e * 1000 <= Date.now()) return null;
    return { phone: data.p };
  } catch {
    return null;
  }
}
