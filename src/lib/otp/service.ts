import { createServiceClient } from "@/lib/supabase/service";
import {
  generateOtpCode,
  hashOtpCode,
  checkOtp,
  canResend,
  OTP_TTL_SECONDS,
  OTP_RESEND_COOLDOWN_SECONDS,
  normalizeIndianPhone,
  type OtpRowState,
} from "./core";
import { getOtpProvider } from "./providers";
import { createVerificationToken } from "./token";
import { logEvent } from "@/lib/log";

const supabase = () => createServiceClient();

export class OtpError extends Error {
  constructor(
    public code:
      | "invalid_phone"
      | "cooldown"
      | "rate_limited"
      | "not_found"
      | "expired"
      | "too_many_attempts"
      | "already_used"
      | "wrong_code"
      | "send_failed",
    message: string,
    public retryAfter = 0,
  ) {
    super(message);
  }
}

/** Find the newest OTP row for a phone. */
interface OtpRecord extends OtpRowState {
  id: string;
}

async function latestOtp(phone: string): Promise<OtpRecord | null> {
  const { data } = await supabase()
    .from("otp_codes")
    .select("id, code_hash, expires_at, attempts, consumed_at, created_at")
    .eq("phone", phone)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as OtpRecord | null) ?? null;
}

/**
 * Generate, store (hashed) and send an OTP.
 * Rate limiting is the caller's job (fail-closed) — this only enforces
 * the resend cooldown.
 */
export async function sendOtp(phoneRaw: string, ip: string): Promise<void> {
  const phone = normalizeIndianPhone(phoneRaw);
  if (!phone) throw new OtpError("invalid_phone", "Enter a valid 10-digit Indian mobile number.");

  const last = await latestOtp(phone);
  if (last && !canResend(last.created_at)) {
    const wait = Math.ceil(
      (new Date(last.created_at).getTime() + OTP_RESEND_COOLDOWN_SECONDS * 1000 - Date.now()) /
        1000,
    );
    throw new OtpError("cooldown", "Please wait before requesting another code.", wait);
  }

  const code = generateOtpCode();
  const { error } = await supabase()
    .from("otp_codes")
    .insert({
      phone,
      code_hash: hashOtpCode(code),
      expires_at: new Date(Date.now() + OTP_TTL_SECONDS * 1000).toISOString(),
      ip,
    });
  if (error) throw new OtpError("send_failed", "Could not create verification code.");

  try {
    await getOtpProvider().send(phone, code);
  } catch (err) {
    logEvent("error", "otp.provider_send_failed", { error: String(err) });
    throw new OtpError("send_failed", "Could not send the code. Please try again.");
  }
}

/** Verify a code; on success marks it consumed and returns a signed token. */
export async function verifyOtp(phoneRaw: string, code: string): Promise<string> {
  const phone = normalizeIndianPhone(phoneRaw);
  if (!phone) throw new OtpError("invalid_phone", "Enter a valid 10-digit Indian mobile number.");

  const row = await latestOtp(phone);
  const result = checkOtp(row, code);
  if (!result.ok) {
    // Count the attempt for wrong codes so brute force is bounded.
    if (result.reason === "wrong_code" && row) {
      await supabase()
        .from("otp_codes")
        .update({ attempts: row.attempts + 1 })
        .eq("id", row.id);
    }
    const messages: Record<string, string> = {
      not_found: "No code requested for this number. Please request one first.",
      expired: "Code expired. Please request a new one.",
      too_many_attempts: "Too many wrong attempts. Please request a new code.",
      already_used: "This code was already used. Please request a new one.",
      wrong_code: "Incorrect code. Please try again.",
    };
    throw new OtpError(result.reason, messages[result.reason] ?? "Verification failed.");
  }

  await supabase()
    .from("otp_codes")
    .update({ consumed_at: new Date().toISOString() })
    .eq("id", row!.id);

  return createVerificationToken(phone);
}
