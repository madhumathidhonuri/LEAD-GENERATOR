"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { STATES, VEHICLE_TYPES, PRODUCT_INTERESTS } from "@/lib/lead-schema";
import type { LeadInput } from "@/lib/lead-schema";

type Status = "idle" | "submitting" | "success" | "error";

export interface LeadFormProps {
  /** Pre-select form values (e.g. state/city on area pages, product on product pages). */
  defaults?: Partial<Pick<LeadInput, "state" | "city" | "productInterest" | "vehicleType">>;
  /** Where this lead came from — stored in leads.source. */
  source?: LeadInput["source"];
  /** Extra payload merged into the POST body (e.g. calculator_inputs). */
  extraPayload?: Record<string, unknown>;
}

const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"] as const;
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
  const attribution = useAttribution();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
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
          source,
          ...extraPayload,
          ...attribution,
        }),
      });

      if (res.ok) {
        setStatus("success");
        form.reset();
      } else {
        const body = await res.json().catch(() => null);
        setErrorMsg(body?.error ?? t("error"));
        setStatus("error");
      }
    } catch {
      setErrorMsg(t("error"));
      setStatus("error");
    }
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

      <form onSubmit={onSubmit} className="mt-6 grid gap-4 sm:grid-cols-2">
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

        {status === "error" && (
          <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700 sm:col-span-2">
            {errorMsg}
          </p>
        )}

        <button
          type="submit"
          disabled={status === "submitting"}
          className="rounded-lg bg-blue-700 px-6 py-3 font-semibold text-white transition hover:bg-blue-600 disabled:opacity-60 sm:col-span-2"
        >
          {status === "submitting" ? t("submitting") : t("submit")}
        </button>
      </form>
    </div>
  );
}
