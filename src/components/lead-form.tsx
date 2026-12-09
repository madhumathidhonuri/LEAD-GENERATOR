"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { STATES, VEHICLE_TYPES, PRODUCT_INTERESTS } from "@/lib/lead-schema";
import type { LeadInput } from "@/lib/lead-schema";
import { useOtp } from "@/components/otp-verification";
import { trackEvent } from "@/lib/analytics";

type Status = "idle" | "submitting" | "success" | "error";

export interface LeadFormProps {
  /** Pre-select form values (e.g. state/city on area pages, product on product pages). */
  defaults?: Partial<Pick<LeadInput, "state" | "city" | "productInterest" | "vehicleType">>;
  /** Where this lead came from — stored in leads.source. */
  source?: LeadInput["source"];
  /** Extra payload merged into the POST body (e.g. calculator_inputs). */
  extraPayload?: Record<string, unknown>;
}

const UTM_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "gclid",
  "fbclid",
] as const;
const LANDING_KEY = "ft_landing_page";

/** Capture UTMs + first landing page URL once per session. */
function useAttribution() {
  const [attribution, setAttribution] = useState<Record<string, string>>({});
  const captured = useRef(false);

  useEffect(() => {
    if (captured.current || typeof window === "undefined") return;
    captured.current = true;

    const params = new URLSearchParams(window.location.search);
    const data: Record<string, string> = {};
    for (const key of UTM_KEYS) {
      const v = params.get(key);
      if (v) data[key] = v.slice(0, 200);
    }
    // Persist click IDs too — they may arrive on an earlier page in the session.
    for (const key of ["gclid", "fbclid"] as const) {
      if (!data[key]) {
        const stored = sessionStorage.getItem(`ft_${key}`);
        if (stored) data[key] = stored;
      } else {
        sessionStorage.setItem(`ft_${key}`, data[key]);
      }
    }

    let landing = sessionStorage.getItem(LANDING_KEY);
    if (!landing) {
      landing = window.location.pathname + window.location.search;
      sessionStorage.setItem(LANDING_KEY, landing);
    }
    data.landing_page = landing.slice(0, 500);

    setAttribution(data);
  }, []);

  return attribution;
}

export function LeadForm({ defaults, source, extraPayload }: LeadFormProps) {
  const t = useTranslations("form");
  const [status, setStatus] = useState<Status>("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const attribution = useAttribution();
  const otp = useOtp();
  const formRef = useRef<HTMLFormElement>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    // Phase 1: phone not yet verified → send OTP and stop.
    if (!otp.token) {
      const phone = String(new FormData(e.currentTarget).get("phone") ?? "");
      if (!phone) return; // browser `required` handles empty
      const sent = await otp.sendOtp(phone);
      if (!sent) setErrorMsg(otp.error ?? t("error"));
      return;
    }

    setStatus("submitting");
    setErrorMsg("");

    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());

    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...data,
          otpToken: otp.token,
          source,
          ...extraPayload,
          ...attribution,
        }),
      });

      if (res.ok) {
        trackEvent("lead_submitted", { source: source ?? "website" });
        setStatus("success");
        form.reset();
        otp.reset();
        setOtpCode("");
      } else {
        const body = await res.json().catch(() => null);
        // Token expired/invalid → force re-verification.
        if (res.status === 403) otp.reset();
        setErrorMsg(body?.error ?? t("error"));
        setStatus("error");
      }
    } catch {
      setErrorMsg(t("error"));
      setStatus("error");
    }
  }

  const [startedTracked, setStartedTracked] = useState(false);

  function onFormFocus() {
    if (!startedTracked) {
      setStartedTracked(true);
      trackEvent("form_started", { source: source ?? "website" });
    }
  }

  async function onVerifyOtp() {
    const phone = String(new FormData(formRef.current!).get("phone") ?? "");
    const ok = await otp.verifyOtp(phone, otpCode);
    if (ok) formRef.current?.requestSubmit();
  }

  if (status === "success") {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-2xl text-emerald-700">
          ✓
        </div>
        <h2 className="mt-4 text-2xl font-bold">{t("successTitle")}</h2>
        <p className="mt-2 text-slate-600">{t("successText")}</p>
      </div>
    );
  }

  const inputCls =
    "w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100";
  const labelCls = "mb-1.5 block text-sm font-medium text-slate-700";

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <h2 className="text-2xl font-bold tracking-tight">{t("title")}</h2>
      <p className="mt-2 text-sm text-slate-600">{t("subtitle")}</p>

      <form
        ref={formRef}
        onSubmit={onSubmit}
        onFocus={onFormFocus}
        className="mt-6 grid gap-4 sm:grid-cols-2"
      >
        {/* Honeypot — hidden from real users */}
        <div className="hidden" aria-hidden="true">
          <label htmlFor="website">Website</label>
          <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
        </div>

        <div>
          <label htmlFor="name" className={labelCls}>
            {t("name")}
          </label>
          <input
            id="name"
            name="name"
            required
            minLength={2}
            maxLength={120}
            placeholder={t("placeholders.name")}
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="phone" className={labelCls}>
            {t("phone")}
          </label>
          <input
            id="phone"
            name="phone"
            type="tel"
            required
            placeholder={t("placeholders.phone")}
            className={inputCls}
            onChange={() => otp.token && otp.reset()}
          />
        </div>
        <div>
          <label htmlFor="city" className={labelCls}>
            {t("city")}
          </label>
          <input
            id="city"
            name="city"
            required
            defaultValue={defaults?.city}
            placeholder={t("placeholders.city")}
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="state" className={labelCls}>
            {t("state")}
          </label>
          <select
            id="state"
            name="state"
            required
            className={inputCls}
            defaultValue={defaults?.state ?? ""}
          >
            <option value="" disabled>
              —
            </option>
            {STATES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="vehicleType" className={labelCls}>
            {t("vehicleType")}
          </label>
          <select
            id="vehicleType"
            name="vehicleType"
            required
            className={inputCls}
            defaultValue={defaults?.vehicleType ?? ""}
          >
            <option value="" disabled>
              —
            </option>
            {VEHICLE_TYPES.map((v) => (
              <option key={v} value={v}>
                {t(`options.vehicle.${v}`)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="vehicleCount" className={labelCls}>
            {t("vehicleCount")}
          </label>
          <input
            id="vehicleCount"
            name="vehicleCount"
            type="number"
            min={1}
            max={10000}
            required
            defaultValue={1}
            className={inputCls}
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="productInterest" className={labelCls}>
            {t("productInterest")}
          </label>
          <div className="grid gap-2 sm:grid-cols-3">
            {PRODUCT_INTERESTS.map((p) => (
              <label
                key={p}
                className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm has-checked:border-blue-600 has-checked:bg-blue-50"
              >
                <input
                  type="radio"
                  name="productInterest"
                  value={p}
                  required
                  defaultChecked={defaults?.productInterest === p}
                  className="accent-blue-700"
                />
                {t(`options.product.${p}`)}
              </label>
            ))}
          </div>
        </div>

        {/* OTP verification step */}
        {otp.sent && !otp.token && (
          <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 sm:col-span-2">
            <p className="text-sm font-medium text-blue-900">{t("otp.sentHint")}</p>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row">
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                placeholder={t("otp.codePlaceholder")}
                className={`${inputCls} tracking-[0.4em] sm:max-w-[10rem]`}
              />
              <button
                type="button"
                onClick={onVerifyOtp}
                disabled={otp.busy !== null || otpCode.length !== 6}
                className="rounded-lg bg-blue-700 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-600 disabled:opacity-60"
              >
                {otp.busy === "verify" ? t("otp.verifying") : t("otp.verify")}
              </button>
            </div>
            {otp.error && <p className="mt-2 text-sm text-red-600">{otp.error}</p>}
            <button
              type="button"
              onClick={async () => {
                const phone = String(new FormData(formRef.current!).get("phone") ?? "");
                await otp.sendOtp(phone);
              }}
              disabled={otp.busy !== null || otp.cooldownLeft > 0}
              className="mt-2 text-xs text-blue-700 underline disabled:opacity-50"
            >
              {t("otp.resend")}
            </button>
          </div>
        )}
        {otp.token && (
          <p className="text-sm font-medium text-emerald-700 sm:col-span-2">
            ✓ {t("otp.verified")}
          </p>
        )}

        {/* Consent (required) */}
        <label className="flex cursor-pointer items-start gap-2 text-xs leading-relaxed text-slate-600 sm:col-span-2">
          <input type="checkbox" name="consent" value="true" required className="mt-0.5 accent-blue-700" />
          <span>
            {t("consent")}{" "}
            <a href="/en/privacy" target="_blank" className="text-blue-700 underline">
              {t("privacyLink")}
            </a>{" "}
            ·{" "}
            <a href="/en/terms" target="_blank" className="text-blue-700 underline">
              {t("termsLink")}
            </a>
          </span>
        </label>

        {status === "error" && (
          <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700 sm:col-span-2">
            {errorMsg}
          </p>
        )}

        <button
          type="submit"
          disabled={status === "submitting" || otp.busy !== null}
          className="rounded-lg bg-blue-700 px-6 py-3 font-semibold text-white transition hover:bg-blue-600 disabled:opacity-60 sm:col-span-2"
        >
          {otp.token
            ? status === "submitting"
              ? t("submitting")
              : t("submit")
            : t("otp.sendCode")}
        </button>
      </form>
    </div>
  );
}
