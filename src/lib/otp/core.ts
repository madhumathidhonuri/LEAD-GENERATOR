/**
 * Pure OTP logic — no I/O, fully unit-testable.
 * Codes are 6 digits, stored only as SHA-256 hashes.
 */
import { createHash, randomInt, timingSafeEqual } from "node:crypto";

export const OTP_LENGTH = 6;
export const OTP_TTL_SECONDS = 5 * 60; // 5 minutes
export const OTP_MAX_ATTEMPTS = 3;
export const OTP_RESEND_COOLDOWN_SECONDS = 30;

/** Normalize an Indian mobile to digits with country code: 91XXXXXXXXXX */
export function normalizeIndianPhone(raw: string): string | null {
  const digits = raw.replace(/[^\d]/g, "");
  let national: string;

  if (digits.startsWith("91") && digits.length === 12) {
    national = digits.slice(2);
  } else if (digits.length === 10) {
    national = digits;
  } else {
    return null;
  }

  // Indian mobiles start with 6-9.
  if (!/^[6-9]\d{9}$/.test(national)) return null;
  return `91${national}`;
}

/** Format for display/SMS: +91 98765 43210 */
export function displayPhone(normalized: string): string {
  const n = normalized.slice(2);
  return `+91 ${n.slice(0, 5)} ${n.slice(5)}`;
}

export function generateOtpCode(): string {
  return randomInt(0, 10 ** OTP_LENGTH)
    .toString()
    .padStart(OTP_LENGTH, "0");
}

export function hashOtpCode(code: string): string {
  return createHash("sha256").update(code.trim()).digest("hex");
}

export function hashesEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a, "hex");
  const bb = Buffer.from(b, "hex");
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export interface OtpRowState {
  code_hash: string;
  expires_at: string; // ISO
  attempts: number;
  consumed_at: string | null;
  created_at: string;
}

export type VerifyResult =
  | { ok: true }
  | {
      ok: false;
      reason:
        "not_found" | "expired" | "too_many_attempts" | "already_used" | "wrong_code" | "cooldown";
    };

export function checkOtp(row: OtpRowState | null, code: string, now = Date.now()): VerifyResult {
  if (!row) return { ok: false, reason: "not_found" };
  if (row.consumed_at) return { ok: false, reason: "already_used" };
  if (new Date(row.expires_at).getTime() <= now) return { ok: false, reason: "expired" };
  if (row.attempts >= OTP_MAX_ATTEMPTS) return { ok: false, reason: "too_many_attempts" };
  if (!/^\d{6}$/.test(code.trim())) return { ok: false, reason: "wrong_code" };
  if (!hashesEqual(hashOtpCode(code), row.code_hash)) {
    return { ok: false, reason: "wrong_code" };
  }
  return { ok: true };
}

/** Whether a resend is allowed given the newest OTP row's created_at. */
export function canResend(lastCreatedAt: string | null, now = Date.now()): boolean {
  if (!lastCreatedAt) return true;
  return now - new Date(lastCreatedAt).getTime() >= OTP_RESEND_COOLDOWN_SECONDS * 1000;
}
