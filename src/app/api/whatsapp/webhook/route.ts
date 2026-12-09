import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { verifyWebhookSignature, normalizeWaPhone, mapMetaError } from "@/lib/notify/meta";
import { logEvent } from "@/lib/log";

/**
 * GET /api/whatsapp/webhook — Meta webhook verification handshake.
 * Configure this URL in Meta App → WhatsApp → Configuration with
 * META_WA_WEBHOOK_VERIFY_TOKEN as the verify token.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");
  const expected = process.env.META_WA_WEBHOOK_VERIFY_TOKEN;

  if (mode === "subscribe" && expected && token === expected && challenge) {
    return new Response(challenge, { status: 200 });
  }
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}

interface WaStatus {
  id: string;
  status: string; // sent | delivered | read | failed
  timestamp?: string;
  recipient_id?: string;
  errors?: { code?: number; title?: string; message?: string }[];
}

interface WaMessage {
  id: string;
  from: string;
  timestamp?: string;
  type: string;
  text?: { body?: string };
}

/** POST /api/whatsapp/webhook — delivery statuses + inbound replies. */
export async function POST(request: Request) {
  const appSecret = process.env.META_WA_APP_SECRET;
  if (!appSecret) {
    logEvent("error", "wa.webhook_misconfigured", { reason: "META_WA_APP_SECRET not set" });
    return NextResponse.json({ error: "Not configured" }, { status: 500 });
  }

  const rawBody = await request.text();
  const signature = request.headers.get("x-hub-signature-256");
  if (!verifyWebhookSignature(rawBody, signature, appSecret)) {
    logEvent("warn", "wa.webhook_bad_signature");
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let body: {
    entry?: {
      changes?: {
        value?: {
          metadata?: { phone_number_id?: string };
          statuses?: WaStatus[];
          messages?: WaMessage[];
        };
      }[];
    }[];
  };
  try {
    body = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Bad payload" }, { status: 400 });
  }

  const supabase = createServiceClient();
  let statusUpdates = 0;
  let inbound = 0;

  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value;
      if (!value) continue;

      for (const s of value.statuses ?? []) {
        const err = s.errors?.[0];
        const reason =
          s.status === "failed" && err
            ? mapMetaError(0, err.code, err.title ?? err.message)
            : null;
        const { error } = await supabase
          .from("notification_log")
          .update({
            status: s.status === "failed" ? "failed" : s.status,
            ...(reason ? { last_error: reason } : {}),
          })
          .eq("provider_message_id", s.id);
        if (!error) statusUpdates++;
      }

      for (const m of value.messages ?? []) {
        // Only record text replies; other types are acknowledged but ignored.
        const { error } = await supabase.from("whatsapp_inbound").upsert(
          {
            wa_message_id: m.id,
            from_phone: normalizeWaPhone(m.from),
            to_phone: value.metadata?.phone_number_id ?? null,
            body: m.type === "text" ? (m.text?.body ?? null) : `[${m.type}]`,
            received_at: m.timestamp
              ? new Date(Number(m.timestamp) * 1000).toISOString()
              : new Date().toISOString(),
          },
          { onConflict: "wa_message_id", ignoreDuplicates: true },
        );
        if (!error) inbound++;
      }
    }
  }

  logEvent("info", "wa.webhook_processed", { statusUpdates, inbound });
  return NextResponse.json({ ok: true });
}
