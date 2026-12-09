import { NextResponse } from "next/server";
import { leadSchema } from "@/lib/lead-schema";
import { createServiceClient } from "@/lib/supabase/service";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const ip = clientIp(request);
  const { allowed, retryAfterSeconds } = rateLimit(`leads:${ip}`);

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

  const supabase = createServiceClient();
  const { error } = await supabase.from("leads").insert({
    name: parsed.data.name,
    phone: parsed.data.phone,
    city: parsed.data.city,
    state: parsed.data.state,
    vehicle_type: parsed.data.vehicleType,
    vehicle_count: parsed.data.vehicleCount,
    product_interest: parsed.data.productInterest,
    status: "new",
    source: "website",
  });

  if (error) {
    console.error("Failed to insert lead:", error);
    return NextResponse.json({ error: "Could not save your request." }, { status: 500 });
  }

  return NextResponse.json({ ok: true }, { status: 201 });
}
