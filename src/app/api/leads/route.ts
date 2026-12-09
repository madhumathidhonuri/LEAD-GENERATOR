import { NextResponse } from "next/server";
import { leadSchema } from "@/lib/lead-schema";
import { createServiceClient } from "@/lib/supabase/service";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";

const EMPTY_TO_NULL = (v: string | undefined) => (v ? v : null);

export async function POST(request: Request) {
  const ip = clientIp(request);
  const { allowed, retryAfterSeconds } = await checkRateLimit(`leads:${ip}`);

  if (!allowed) {
    return NextResponse.json(
      { error: "Too many submissions. Please try again later." },
      { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = leadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed.", issues: parsed.error.issues },
      { status: 422 },
    );
  }

  // Honeypot tripped — pretend success so bots don't retry.
  if (parsed.data.website) {
    return NextResponse.json({ ok: true });
  }

  const d = parsed.data;
  const supabase = createServiceClient();
  const { error } = await supabase.from("leads").insert({
    name: d.name,
    phone: d.phone,
    city: d.city,
    state: d.state,
    vehicle_type: d.vehicleType,
    vehicle_count: d.vehicleCount,
    product_interest: d.productInterest,
    status: "new",
    source: d.source ?? "website",
    utm_source: EMPTY_TO_NULL(d.utm_source),
    utm_medium: EMPTY_TO_NULL(d.utm_medium),
    utm_campaign: EMPTY_TO_NULL(d.utm_campaign),
    utm_term: EMPTY_TO_NULL(d.utm_term),
    utm_content: EMPTY_TO_NULL(d.utm_content),
    landing_page: EMPTY_TO_NULL(d.landing_page),
    calculator_inputs: d.calculator_inputs ?? null,
  });

  if (error) {
    console.error("Failed to insert lead:", error);
    return NextResponse.json({ error: "Could not save your request." }, { status: 500 });
  }

  return NextResponse.json({ ok: true }, { status: 201 });
}
