import { createServiceClient } from "@/lib/supabase/service";
import { getNotifier, type NotifyChannel } from "./providers";
import { siteConfig } from "@/lib/site-config";
import { logEvent } from "@/lib/log";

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

function adminUrl(leadId: string): string {
  return `${process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"}/admin/leads/${leadId}`;
}

export function leadMessageBody(lead: NotifiableLead): string {
  return [
    `New lead: ${lead.name}`,
    `Phone: ${lead.phone}`,
    `Location: ${lead.city}, ${lead.state}`,
    `Vehicle: ${lead.vehicle_type} × ${lead.vehicle_count}`,
    `Interest: ${lead.product_interest}`,
    `View: ${adminUrl(lead.id)}`,
  ].join("\n");
}

/**
 * Ordered WhatsApp template body params (must match the approved Meta
 * template): customer name, phone, city, vehicle type + count,
 * product interest, lead link.
 */
export function leadTemplateParams(lead: NotifiableLead): string[] {
  return [
    lead.name,
    lead.phone,
    lead.city,
    `${lead.vehicle_type} × ${lead.vehicle_count}`,
    lead.product_interest,
    adminUrl(lead.id),
  ];
}

/**
 * Enqueue notifications for the assignee's enabled channels.
 * Durable: rows sit in notification_queue until the cron route delivers them.
 * NEVER throws — failures are logged, the lead save is unaffected.
 */
export async function enqueueNotifications(
  lead: NotifiableLead,
  assignee: {
    id: string;
    email: string | null;
    phone: string | null;
    notification_prefs: ProfilePrefs | null;
  },
): Promise<void> {
  const prefs = assignee.notification_prefs ?? {};
  const body = leadMessageBody(lead);
  const supabase = createServiceClient();

  const channels: { channel: NotifyChannel; to: string | null }[] = [
    { channel: "whatsapp", to: assignee.phone },
    { channel: "sms", to: assignee.phone },
    { channel: "email", to: assignee.email },
  ];

  const rows = channels
    .filter(({ channel, to }) => to && prefs[channel as keyof ProfilePrefs] !== false)
    .map(({ channel, to }) => ({
      lead_id: lead.id,
      channel,
      provider: getNotifier(channel).name,
      recipient: to!,
      payload: {
        to: to!,
        body,
        subject: `New ${siteConfig.companyName} lead: ${lead.name}`,
        ...(channel === "whatsapp" ? { templateParams: leadTemplateParams(lead) } : {}),
      },
    }));

  if (rows.length === 0) return;

  const { error } = await supabase.from("notification_queue").insert(rows);
  if (error) {
    logEvent("error", "notify.enqueue_failed", { error: error.message, leadId: lead.id });
    await supabase.from("notification_log").insert(
      rows.map((r) => ({
        lead_id: lead.id,
        channel: r.channel,
        provider: r.provider,
        recipient: r.recipient,
        status: "failed",
        attempts: 0,
        last_error: `enqueue failed: ${error.message}`,
      })),
    );
  }
}
