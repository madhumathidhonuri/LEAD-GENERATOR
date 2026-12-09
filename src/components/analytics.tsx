"use client";

import { useEffect } from "react";

/**
 * Loads GA4 + Meta Pixel when NEXT_PUBLIC_GA_ID / NEXT_PUBLIC_META_PIXEL_ID
 * are set. Renders nothing.
 */
export function Analytics() {
  const gaId = process.env.NEXT_PUBLIC_GA_ID;
  const pixelId = process.env.NEXT_PUBLIC_META_PIXEL_ID;

  useEffect(() => {
    if (gaId && !document.getElementById("ga-gtag")) {
      const s = document.createElement("script");
      s.id = "ga-gtag";
      s.async = true;
      s.src = `https://www.googletagmanager.com/gtag/js?id=${gaId}`;
      document.head.appendChild(s);
      const w = window as unknown as { dataLayer?: unknown[]; gtag?: (...a: unknown[]) => void };
      w.dataLayer = w.dataLayer ?? [];
      w.gtag = function (...args: unknown[]) {
        w.dataLayer!.push(args);
      };
      w.gtag("js", new Date());
      w.gtag("config", gaId);
    }

    if (pixelId && !document.getElementById("meta-pixel")) {
      const w = window as unknown as { fbq?: (...a: unknown[]) => void; _fbq?: unknown };
      // Standard Meta Pixel snippet
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const fbq: any = function (...args: unknown[]) {
        if (fbq.callMethod) fbq.callMethod(...args);
        else fbq.queue.push(args);
      };
      fbq.push = fbq;
      fbq.loaded = true;
      fbq.version = "2.0";
      fbq.queue = [];
      w.fbq = fbq;
      w._fbq = fbq;
      const s = document.createElement("script");
      s.id = "meta-pixel";
      s.async = true;
      s.src = "https://connect.facebook.net/en_US/fbevents.js";
      document.head.appendChild(s);
      fbq("init", pixelId);
      fbq("track", "PageView");
    }
  }, [gaId, pixelId]);

  return null;
}
