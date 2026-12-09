"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { estimateSavings } from "@/lib/calculator";
import { VEHICLE_TYPES, STATES } from "@/lib/lead-schema";
import { siteConfig } from "@/lib/site-config";

const inr = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });

export function SavingsCalculator() {
  const t = useTranslations("calculator");
  const tf = useTranslations("form");

  const [vehicleCount, setVehicleCount] = useState(5);
  const [vehicleType, setVehicleType] = useState("truck");
  const [fuelSpend, setFuelSpend] = useState(15000);
  const [showGate, setShowGate] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [status, setStatus] = useState<"idle" | "submitting" | "error">("idle");

  const inputs = {
    vehicleCount,
    vehicleType,
    monthlyFuelSpendPerVehicle: fuelSpend || siteConfig.calculator.defaultMonthlyFuelSpend,
  };
  const estimate = estimateSavings(inputs);

  async function onGateSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("submitting");
    const data = Object.fromEntries(new FormData(e.currentTarget).entries());

    const params = new URLSearchParams(window.location.search);
    const utm: Record<string, string> = {};
    for (const k of ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"]) {
      const v = params.get(k);
      if (v) utm[k] = v;
    }
    const landing =
      sessionStorage.getItem("ft_landing_page") ??
      window.location.pathname + window.location.search;

    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...data,
          vehicleType,
          productInterest: "both",
          source: "calculator",
          calculator_inputs: inputs,
          landing_page: landing,
          ...utm,
        }),
      });
      if (res.ok) setSubmitted(true);
      else setStatus("error");
    } catch {
      setStatus("error");
    }
  }

  const inputCls =
    "w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100";
  const labelCls = "mb-1.5 block text-sm font-medium text-slate-700";

  return (
    <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      {/* Inputs */}
      <div className="grid gap-5 sm:grid-cols-3">
        <div>
          <label htmlFor="calc-count" className={labelCls}>
            {t("vehicleCount")}
          </label>
          <input
            id="calc-count"
            type="number"
            min={1}
            max={10000}
            value={vehicleCount}
            onChange={(e) => setVehicleCount(Math.max(0, Number(e.target.value) || 0))}
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="calc-type" className={labelCls}>
            {tf("vehicleType")}
          </label>
          <select
            id="calc-type"
            value={vehicleType}
            onChange={(e) => setVehicleType(e.target.value)}
            className={inputCls}
          >
            {VEHICLE_TYPES.map((v) => (
              <option key={v} value={v}>
                {tf(`options.vehicle.${v}`)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="calc-fuel" className={labelCls}>
            {t("monthlyFuelSpend")}
          </label>
          <input
            id="calc-fuel"
            type="number"
            min={0}
            step={500}
            value={fuelSpend}
            onChange={(e) => setFuelSpend(Math.max(0, Number(e.target.value) || 0))}
            className={inputCls}
          />
        </div>
      </div>

      {/* Estimate range */}
      <div className="mt-8 rounded-xl bg-gradient-to-br from-blue-700 to-blue-900 p-6 text-white">
        <p className="text-sm text-blue-200">{t("estimateTitle")}</p>
        <p className="mt-2 text-3xl font-bold sm:text-4xl">
          {inr(estimate.monthlyMin)} – {inr(estimate.monthlyMax)}
          <span className="ml-2 text-lg font-medium text-blue-200">{t("perMonth")}</span>
        </p>
        <p className="mt-2 text-blue-200">
          {t("perYearRange", {
            min: inr(estimate.yearlyMin),
            max: inr(estimate.yearlyMax),
          })}
        </p>
        <p className="mt-3 text-xs text-blue-300">
          {t("basedOnSpend", {
            amount: inr(estimate.totalMonthlySpend),
            min: siteConfig.savingsPercent.min,
            max: siteConfig.savingsPercent.max,
          })}
        </p>
      </div>

      {/* Gate */}
      {!showGate ? (
        <button
          onClick={() => setShowGate(true)}
          className="mt-6 w-full rounded-lg bg-amber-400 px-6 py-3 font-semibold text-slate-900 transition hover:bg-amber-300 sm:w-auto"
        >
          {t("seeBreakdown")}
        </button>
      ) : submitted ? (
        <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-800">
          {tf("successTitle")} — {tf("successText")}
        </div>
      ) : (
        <form
          onSubmit={onGateSubmit}
          className="mt-6 grid gap-4 rounded-xl border border-slate-200 p-5 sm:grid-cols-3"
        >
          <div>
            <label htmlFor="gate-name" className={labelCls}>
              {tf("name")}
            </label>
            <input id="gate-name" name="name" required minLength={2} className={inputCls} />
          </div>
          <div>
            <label htmlFor="gate-phone" className={labelCls}>
              {tf("phone")}
            </label>
            <input id="gate-phone" name="phone" type="tel" required className={inputCls} />
          </div>
          <div>
            <label htmlFor="gate-city" className={labelCls}>
              {tf("city")}
            </label>
            <input id="gate-city" name="city" required className={inputCls} />
          </div>
          <div>
            <label htmlFor="gate-state" className={labelCls}>
              {tf("state")}
            </label>
            <select id="gate-state" name="state" required className={inputCls} defaultValue="">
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
          {status === "error" && (
            <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700 sm:col-span-3">
              {tf("error")}
            </p>
          )}
          <button
            type="submit"
            disabled={status === "submitting"}
            className="rounded-lg bg-blue-700 px-6 py-3 font-semibold text-white hover:bg-blue-600 disabled:opacity-60 sm:col-span-3"
          >
            {status === "submitting" ? tf("submitting") : t("unlockBreakdown")}
          </button>
        </form>
      )}
    </div>
  );
}
