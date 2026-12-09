import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { getNotifier, type NotifyChannel } from "@/lib/notify/providers";
import { enqueueNotifications, type NotifiableLead } from "@/lib/notify/service";
import { logEvent } from "@/lib/log";

export const maxDuration = 60;

const MAX_QUEUE_PER_RUN = 50;
const STALE_NEW_MINUTES = 15;

/** Exponential backoff: attempt n waits 2^n minutes (2,4,8,16…). */
function backoffMinutes(attempts: number) {
  return Math.min(2 ** attempts, 60);
}

interface QueueRow {
  id: string;
  lead_id: string;
  channel: string;
  recipient: string;
  payload: {
    to: string;
    body: string;
    subject?: string;
    templateParams?: string[];
    templateName?: string;
    templateLanguage?: string;
  };
  attempts: number;
  max_attempts: number;
}

async function processQueue(supabase: ReturnType<typeof createServiceClient>) {
  const { data: rows, error } = await supabase
    .from("notification_queue")
    .select("id, lead_id, channel, recipient, payload, attempts, max_attempts")
    .eq("status", "pending")
    .lte("next_attempt_at", new Date().toISOString())
    .order("created_at", { ascending: true })
    .limit(MAX_QUEUE_PER_RUN);

  if (error) {
    logEvent("error", "cron.queue_fetch_failed", { error: error.message });
    return { processed: 0, failed: 0 };
  }

  let sent = 0;
  let failed = 0;

  for (const row of (rows ?? []) as QueueRow[]) {
    const channel = row.channel as NotifyChannel;
    try {
      const providerMessageId = await getNotifier(channel).send({
        channel,
        to: row.payload.to || row.recipient,
        body: row.payload.body,
        subject: row.payload.subject,
        templateParams: row.payload.templateParams,
        templateName: row.payload.templateName,
        templateLanguage: row.payload.templateLanguage,
      });

      await supabase
        .from("notification_queue")
        .update({
          status: "sent",
          sent_at: new Date().toISOString(),
          provider_message_id: providerMessageId ?? null,
        })
        .eq("id", row.id);
      await supabase.from("notification_log").insert({
        lead_id: row.lead_id,
        channel,
        provider: getNotifier(channel).name,
        recipient: row.recipient,
        status: "sent",
        attempts: row.attempts + 1,
        provider_message_id: providerMessageId ?? null,
      });
      sent++;
    } catch (err) {
      const attempts = row.attempts + 1;
      const exhausted = attempts >= row.max_attempts;
      const message = err instanceof Error ? err.message : String(err);

      await supabase
        .from("notification_queue")
        .update({
          attempts,
          status: exhausted ? "failed" : "pending",
          next_attempt_at: new Date(
            Date.now() + backoffMinutes(attempts) * 60_000,
          ).toISOString(),
          last_error: message,
        })
        .eq("id", row.id);

      if (exhausted) {
        await supabase.from("notification_log").insert({
          lead_id: row.lead_id,
          channel,
          provider: getNotifier(channel).name,
          recipient: row.recipient,
          status: "failed",
          attempts,
          last_error: message,
        });
        failed++;
      }
      logEvent("warn", "cron.notify_failed", { queueId: row.id, channel, attempts, error: message });
    }
  }

  return { processed: rows?.length ?? 0, sent, failed };
}

/** Alert assignee + admin about leads stuck in "new" > 15 min (once per lead). */
async function alertStaleNewLeads(supabase: ReturnType<typeof createServiceClient>) {
  const cutoff = new Date(Date.now() - STALE_NEW_MINUTES * 60_000).toISOString();
  const { data: stale } = await supabase
    .from("leads")
    .select("id, name, phone, city, state, vehicle_type, vehicle_count, product_interest, assigned_to")
    .eq("status", "new")
    .is("new_alerted_at", null)
    .lt("created_at", cutoff)
    .limit(50);

  if (!stale?.length) return 0;

  // Find an admin as fallback recipient.
  const { data: admin } = await supabase
    .from("profiles")
    .select("id, phone, notification_prefs")
    .eq("role", "admin")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  const { data: authAdmin } = admin
    ? await supabase.auth.admin.getUserById(admin.id)
    : { data: null };

  let alerted = 0;
  for (const lead of stale as (NotifiableLead & { assigned_to: string | null })[]) {
    const recipients = new Set<string>();

    if (lead.assigned_to) {
      const { data: p } = await supabase
        .from("profiles")
        .select("id, phone, notification_prefs")
        .eq("id", lead.assigned_to)
        .single();
      if (p) {
        const { data: au } = await supabase.auth.admin.getUserById(p.id);
        await enqueueNotifications(lead, {
          id: p.id,
          email: au?.user?.email ?? null,
          phone: p.phone,
          notification_prefs: p.notification_prefs,
        });
        recipients.add(p.id);
      }
    }
    if (admin && !recipients.has(admin.id)) {
      await enqueueNotifications(
        { ...lead, name: `[STALE] ${lead.name}` },
        {
          id: admin.id,
          email: authAdmin?.user?.email ?? null,
          phone: admin.phone,
          notification_prefs: admin.notification_prefs,
        },
      );
    }

    await supabase
      .from("leads")
      .update({ new_alerted_at: new Date().toISOString() })
      .eq("id", lead.id);
    alerted++;
  }
  return alerted;
}

async function handler(request: Request) {
  // Cron auth is mandatory: unset secret → refuse to run; set → require Bearer.
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    logEvent("error", "cron.misconfigured", { reason: "CRON_SECRET not set" });
    return NextResponse.json(
      { error: "Cron endpoint is not configured." },
      { status: 500 },
    );
  }
  const auth = request.headers.get("authorization");
  if (auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createServiceClient();
  const queue = await processQueue(supabase);
  const stale = await alertStaleNewLeads(supabase);

  logEvent("info", "cron.process_done", { ...queue, stale_alerted: stale });
  return NextResponse.json({ ok: true, ...queue, stale_alerted: stale });
}

export async function GET(request: Request) {
  return handler(request);
}

export async function POST(request: Request) {
  return handler(request);
}
