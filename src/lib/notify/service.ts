import { createServiceClient } from "@/lib/supabase/service";
import { getNotifier, type NotifyChannel, type NotificationMessage } from "./providers";
import { siteConfig } from "@/lib/site-config";

const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 1000;

export interface NotifiableLead {
  id: string;
  name: string;
  phone: string;
  city: string;
  state: string;
  vehicle_type: string;
  vehicle_count: number;
  product_interest: string;
}

interface ProfilePrefs {
  whatsapp?: boolean;
  sms?: boolean;
  email?: boolean;
}

function buildMessage(lead: NotifiableLead, channel: NotifyChannel): NotificationMessage {
  const adminUrl = `${process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"}/admin/leads/${lead.id}`;
  const body = [
    `New lead: ${lead.name}`,
    `Phone: ${lead.phone}`,
    `Location: ${lead.city}, ${lead.state}`,
    `Vehicle: ${lead.vehicle_type} × ${lead.vehicle_count}`,
    `Interest: ${lead.product_interest}`,
    `View: ${adminUrl}`,
  ].join("\n");

  return {
    channel,
    to: "", // filled by caller per channel
    body,
    subject: `New ${siteConfig.companyName} lead: ${lead.name}`,
  };
}

async function sendWithRetry(msg: NotificationMessage): Promise<void> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      await getNotifier(msg.channel).send(msg);
      return;
    } catch (err) {
      lastErr = err;
      if (attempt < MAX_ATTEMPTS) {
        await new Promise((r) => setTimeout(r, RETRY_DELAY_MS * attempt));
      }
    }
  }
  throw lastErr;
}

async function logNotification(entry: {
  lead_id: string;
  channel: string;
  provider: string;
  recipient: string;
  status: "sent" | "failed";
  attempts: number;
  last_error?: string;
}) {
  const supabase = createServiceClient();
  await supabase.from("notification_log").insert({
    lead_id: entry.lead_id,
    channel: entry.channel,
    provider: entry.provider,
    recipient: entry.recipient,
    status: entry.status,
    attempts: entry.attempts,
    last_error: entry.last_error ?? null,
  });
}

/**
 * Notify the assigned staff member on their enabled channels.
 * NEVER throws — failures are logged to notification_log.
 */
export async function notifyAssignee(
  lead: NotifiableLead,
  assignee: {
    id: string;
    email: string | null;
    phone: string | null;
    notification_prefs: ProfilePrefs | null;
  },
): Promise<void> {
  const prefs = assignee.notification_prefs ?? {};

  const channels: { channel: NotifyChannel; to: string | null }[] = [
    { channel: "whatsapp", to: assignee.phone },
    { channel: "sms", to: assignee.phone },
    { channel: "email", to: assignee.email },
  ];

  for (const { channel, to } of channels) {
    if (prefs[channel as keyof ProfilePrefs] === false) continue; // opt-out
    if (!to) continue;

    const msg = { ...buildMessage(lead, channel), to };
    try {
      await sendWithRetry(msg);
      await logNotification({
        lead_id: lead.id,
        channel,
        provider: getNotifier(channel).name,
        recipient: to,
        status: "sent",
        attempts: MAX_ATTEMPTS,
      });
    } catch (err) {
      console.error(`Notification ${channel} failed for lead ${lead.id}:`, err);
      await logNotification({
        lead_id: lead.id,
        channel,
        provider: getNotifier(channel).name,
        recipient: to,
        status: "failed",
        attempts: MAX_ATTEMPTS,
        last_error: err instanceof Error ? err.message : String(err),
      }).catch((e) => console.error("Failed to write notification_log:", e));
    }
  }
}
