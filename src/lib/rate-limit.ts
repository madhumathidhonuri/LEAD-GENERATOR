import { createServiceClient } from "./supabase/service";
import { logEvent } from "./log";

/**
 * Rate limiting with two providers:
 *  - "supabase" (serverless-safe): fixed-window counters in the
 *    public.rate_limits table via the rate_limit_hit() RPC. Requires
 *    migration 0002 and SUPABASE_SERVICE_ROLE_KEY.
 *  - "memory" (default, local dev): in-memory fixed window. Best-effort only —
 *    on serverless each instance has its own counter.
 *
 * Select with RATE_LIMIT_PROVIDER=supabase|memory (default: supabase when
 * the service key is configured, otherwise memory).
 */

const WINDOW_SECONDS = 10 * 60; // 10 minutes
const MAX_REQUESTS = 5;

interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

// ---------- memory provider ----------
const hits = new Map<string, { count: number; resetAt: number }>();

const sweeper = setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of hits) {
    if (entry.resetAt <= now) hits.delete(key);
  }
}, WINDOW_SECONDS * 1000);
sweeper.unref?.();

function memoryRateLimit(key: string): RateLimitResult {
  const now = Date.now();
  const entry = hits.get(key);

  if (!entry || entry.resetAt <= now) {
    hits.set(key, { count: 1, resetAt: now + WINDOW_SECONDS * 1000 });
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (entry.count >= MAX_REQUESTS) {
    return { allowed: false, retryAfterSeconds: Math.ceil((entry.resetAt - now) / 1000) };
  }
  entry.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

// ---------- supabase provider ----------
async function supabaseRateLimit(key: string): Promise<RateLimitResult> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("rate_limit_hit", {
    p_key: key,
    p_window_seconds: WINDOW_SECONDS,
    p_max: MAX_REQUESTS,
  });

  if (error) {
    // Fail open but log — availability beats strict limiting for a contact form.
    logEvent("error", "rate_limit.hit_failed", { error: error.message });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  const row = Array.isArray(data) ? data[0] : data;
  return {
    allowed: Boolean(row?.allowed),
    retryAfterSeconds: Number(row?.retry_after ?? 0),
  };
}

function provider(): "supabase" | "memory" {
  const explicit = process.env.RATE_LIMIT_PROVIDER;
  if (explicit === "supabase" || explicit === "memory") return explicit;
  return process.env.SUPABASE_SERVICE_ROLE_KEY ? "supabase" : "memory";
}

/**
 * Fail-closed variant for sensitive endpoints (OTP). Throws if the
 * rate-limit backend errors so callers can reject the request.
 */
export async function checkRateLimitStrict(
  key: string,
  max = MAX_REQUESTS,
  windowSeconds = WINDOW_SECONDS,
): Promise<RateLimitResult> {
  if (provider() === "memory") {
    // Memory provider ignores custom limits; reuse the shared window.
    return memoryRateLimit(`${key}:${max}:${windowSeconds}`);
  }
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("rate_limit_hit", {
    p_key: key,
    p_window_seconds: windowSeconds,
    p_max: max,
  });
  if (error) throw new Error(`rate_limit_hit failed: ${error.message}`);
  const row = Array.isArray(data) ? data[0] : data;
  return {
    allowed: Boolean(row?.allowed),
    retryAfterSeconds: Number(row?.retry_after ?? 0),
  };
}

export async function checkRateLimit(key: string): Promise<RateLimitResult> {
  return provider() === "supabase" ? supabaseRateLimit(key) : memoryRateLimit(key);
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? "unknown";
}
