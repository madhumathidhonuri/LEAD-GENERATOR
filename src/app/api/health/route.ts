import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { logEvent } from "@/lib/log";

/**
 * GET /api/health — liveness + Supabase connectivity check.
 * No sensitive data returned.
 */
export async function GET() {
  const started = Date.now();
  let db: "ok" | "error" = "ok";

  try {
    const supabase = createServiceClient();
    const { error } = await supabase.from("leads").select("id", { count: "exact", head: true });
    if (error) db = "error";
  } catch {
    db = "error";
  }

  const healthy = db === "ok";
  logEvent(healthy ? "info" : "error", "health.check", { db, ms: Date.now() - started });

  return NextResponse.json(
    { status: healthy ? "ok" : "degraded", db, ms: Date.now() - started },
    { status: healthy ? 200 : 503 },
  );
}
