"use client";

import { useCallback, useEffect, useState } from "react";
import { trackEvent } from "@/lib/analytics";

/**
 * Shared OTP flow for public forms:
 *   sendOtp(phone) → user receives code → verifyOtp(phone, code) → token
 * The token is included as `otpToken` in the lead submission.
 */
export function useOtp() {
  const [token, setToken] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState<"send" | "verify" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cooldownLeft, setCooldownLeft] = useState(0);

  // Countdown for the resend cooldown (render-safe, no Date.now in render).
  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const id = setInterval(() => setCooldownLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [cooldownLeft > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const sendOtp = useCallback(async (phone: string): Promise<boolean> => {
    setBusy("send");
    setError(null);
    try {
      const res = await fetch("/api/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      const body = await res.json().catch(() => null);
      if (res.ok) {
        setSent(true);
        setCooldownLeft(30);
        trackEvent("otp_sent");
        return true;
      }
      setError(body?.error ?? "Could not send code.");
      return false;
    } catch {
      setError("Network error. Please try again.");
      return false;
    } finally {
      setBusy(null);
    }
  }, []);

  const verifyOtp = useCallback(async (phone: string, code: string): Promise<boolean> => {
    setBusy("verify");
    setError(null);
    try {
      const res = await fetch("/api/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, code }),
      });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.verificationToken) {
        setToken(body.verificationToken);
        trackEvent("otp_verified");
        return true;
      }
      setError(body?.error ?? "Verification failed.");
      return false;
    } catch {
      setError("Network error. Please try again.");
      return false;
    } finally {
      setBusy(null);
    }
  }, []);

  const reset = useCallback(() => {
    setToken(null);
    setSent(false);
    setError(null);
  }, []);

  return { token, sent, busy, error, cooldownLeft, sendOtp, verifyOtp, reset };
}
