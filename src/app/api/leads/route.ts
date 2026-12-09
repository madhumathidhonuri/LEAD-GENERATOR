import { NextResponse } from "next/server";
import { leadSchema } from "@/lib/lead-schema";
import { createServiceClient } from "@/lib/supabase/service";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { verifyToken } from "@/lib/otp/token";
import { normalizeIndianPhone } from "@/lib/otp/core";
import { assignLead } from "@/lib/assignment";
import { enqueueNotifications } from "@/lib/notify/service";
import { logEvent } from "@/lib/log";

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

  // OTP gate: token must be valid AND match the submitted phone number.
  const tokenData = verifyToken(parsed.data.otpToken);
  const submittedPhone = normalizeIndianPhone(parsed.data.phone);
  if (!tokenData || !submittedPhone || tokenData.phone !== submittedPhone) {
    return NextResponse.json(
      { error: "Phone not verified. Please verify your number and try again." },
      { status: 403 },
    );
  }

  const d = parsed.data;
  const supabase = createServiceClient();

  const { data: inserted, error } = await supabase
    .from("leads")
    .insert({
      name: d.name,
      phone: d.phone,
      city: d.city,
      state: d.state,
      vehicle_type: d.vehicleType,
      vehicle_count: d.vehicleCount,
      product_interest: d.productInterest,
      status: "new",
      source: d.source ?? "website",
      verified_at: new Date().toISOString(),
      phone_verified: true,
      consent_given_at: new Date().toISOString(),
      consent_version: "v1",
      utm_source: EMPTY_TO_NULL(d.utm_source),
      utm_medium: EMPTY_TO_NULL(d.utm_medium),
      utm_campaign: EMPTY_TO_NULL(d.utm_campaign),
      utm_term: EMPTY_TO_NULL(d.utm_term),
      utm_content: EMPTY_TO_NULL(d.utm_content),
      landing_page: EMPTY_TO_NULL(d.landing_page),
      gclid: EMPTY_TO_NULL(d.gclid),
      fbclid: EMPTY_TO_NULL(d.fbclid),
      calculator_inputs: d.calculator_inputs ?? null,
    })
    .select("id, name, phone, city, state, vehicle_type, vehicle_count, product_interest")
    .single();

  if (error || !inserted) {
    logEvent("error", "leads.insert_failed", { error: error.message });
    return NextResponse.json({ error: "Could not save your request." }, { status: 500 });
  }

  // Auto-assign + notify. Failures here must never fail the request —
  // the lead is already saved.
  try {
    const { assignedTo } = await assignLead(supabase, {
      id: inserted.id,
      state: inserted.state,
      city: inserted.city,
    });

    if (assignedTo) {
      const [{ data: profile }, { data: authUser }] = await Promise.all([
        supabase
          .from("profiles")
          .select("id, phone, notification_prefs")
          .eq("id", assignedTo)
          .single(),
        supabase.auth.admin.getUserById(assignedTo),
      ]);

      if (profile) {
        await enqueueNotifications(inserted, {
          id: profile.id,
          email: authUser?.user?.email ?? null,
          phone: profile.phone,
          notification_prefs: profile.notification_prefs,
        });
      }
    }
  } catch (err) {
    logEvent("error", "leads.post_save_failed", { leadId: inserted.id, error: String(err) });
  }

  return NextResponse.json({ ok: true }, { status: 201 });
}
