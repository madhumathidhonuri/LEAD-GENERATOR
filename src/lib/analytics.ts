"use client";

/** Fire a GA4 + Meta Pixel event if the tags are loaded. Safe to call anywhere client-side. */
export function trackEvent(name: string, params: Record<string, unknown> = {}) {
  if (typeof window === "undefined") return;
  const w = window as unknown as {
    gtag?: (...args: unknown[]) => void;
    fbq?: (...args: unknown[]) => void;
  };
  w.gtag?.("event", name, params);
  w.fbq?.("trackCustom", name, params);
}
