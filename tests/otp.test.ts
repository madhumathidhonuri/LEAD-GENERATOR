import { describe, it, expect } from "vitest";
import {
  normalizeIndianPhone,
  displayPhone,
  generateOtpCode,
  hashOtpCode,
  hashesEqual,
  checkOtp,
  canResend,
  OTP_TTL_SECONDS,
  OTP_MAX_ATTEMPTS,
} from "@/lib/otp/core";

describe("normalizeIndianPhone", () => {
  it("accepts 10-digit mobiles starting 6-9", () => {
    expect(normalizeIndianPhone("9876543210")).toBe("919876543210");
    expect(normalizeIndianPhone("+91 98765 43210")).toBe("919876543210");
    expect(normalizeIndianPhone("919876543210")).toBe("919876543210");
  });
  it("rejects invalid numbers", () => {
    expect(normalizeIndianPhone("1234567890")).toBeNull(); // starts with 1
    expect(normalizeIndianPhone("5876543210")).toBeNull(); // starts with 5
    expect(normalizeIndianPhone("987654321")).toBeNull(); // 9 digits
    expect(normalizeIndianPhone("abc")).toBeNull();
    expect(normalizeIndianPhone("+1 415 555 2671")).toBeNull();
  });
});

describe("displayPhone", () => {
  it("formats normalized numbers", () => {
    expect(displayPhone("919876543210")).toBe("+91 98765 43210");
  });
});

describe("generateOtpCode / hashing", () => {
  it("generates 6-digit codes", () => {
    for (let i = 0; i < 20; i++) expect(generateOtpCode()).toMatch(/^\d{6}$/);
  });
  it("hashes deterministically and compares safely", () => {
    expect(hashOtpCode("123456")).toBe(hashOtpCode("123456"));
    expect(hashesEqual(hashOtpCode("123456"), hashOtpCode("123456"))).toBe(true);
    expect(hashesEqual(hashOtpCode("123456"), hashOtpCode("654321"))).toBe(false);
  });
});

function row(overrides = {}) {
  return {
    code_hash: hashOtpCode("123456"),
    expires_at: new Date(Date.now() + OTP_TTL_SECONDS * 1000).toISOString(),
    attempts: 0,
    consumed_at: null,
    created_at: new Date().toISOString(),
    ...overrides,
  };
}

describe("checkOtp", () => {
  it("accepts a correct, fresh code", () => {
    expect(checkOtp(row(), "123456")).toEqual({ ok: true });
  });
  it("rejects wrong code", () => {
    expect(checkOtp(row(), "000000")).toEqual({ ok: false, reason: "wrong_code" });
  });
  it("rejects expired codes", () => {
    const r = row({ expires_at: new Date(Date.now() - 1000).toISOString() });
    expect(checkOtp(r, "123456")).toEqual({ ok: false, reason: "expired" });
  });
  it("rejects after max attempts", () => {
    const r = row({ attempts: OTP_MAX_ATTEMPTS });
    expect(checkOtp(r, "123456")).toEqual({ ok: false, reason: "too_many_attempts" });
  });
  it("rejects consumed codes", () => {
    const r = row({ consumed_at: new Date().toISOString() });
    expect(checkOtp(r, "123456")).toEqual({ ok: false, reason: "already_used" });
  });
  it("rejects missing rows and malformed codes", () => {
    expect(checkOtp(null, "123456")).toEqual({ ok: false, reason: "not_found" });
    expect(checkOtp(row(), "12ab56")).toEqual({ ok: false, reason: "wrong_code" });
  });
});

describe("canResend", () => {
  it("blocks resend within 30s cooldown", () => {
    const recent = new Date(Date.now() - 10_000).toISOString();
    expect(canResend(recent)).toBe(false);
  });
  it("allows resend after cooldown or with no prior code", () => {
    const old = new Date(Date.now() - 31_000).toISOString();
    expect(canResend(old)).toBe(true);
    expect(canResend(null)).toBe(true);
  });
});
