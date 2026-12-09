import { createHmac, timingSafeEqual } from "node:crypto";
import { createServiceClient } from "@/lib/supabase/service";
import { logEvent } from "@/lib/log";
import type { Notifier, NotificationMessage } from "./providers";

/**
 * Meta WhatsApp Cloud API provider.
 * Env: META_WA_PHONE_NUMBER_ID, META_WA_ACCESS_TOKEN, META_WA_API_VERSION,
 *      META_WA_LEAD_TEMPLATE_NAME, META_WA_TEMPLATE_LANGUAGE (default "en").
 *
 * Business-initiated messages MUST use an approved template. Free-form text
 * is only allowed inside the 24-hour customer-service window (the recipient
 * must have messaged us recently — tracked in whatsapp_inbound).
 */

export function normalizeWaPhone(phone: string): string {
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length === 10) digits = `91${digits}`; // Indian default
  return digits;
}

export interface TemplateMessage {
  to: string;
  templateName: string;
  language: string;
  params: string[];
}

export function buildTemplatePayload(t: TemplateMessage) {
  return {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: normalizeWaPhone(t.to),
    type: "template",
    template: {
      name: t.templateName,
      language: { code: t.language },
      components:
        t.params.length > 0
          ? [
              {
                type: "body",
                parameters: t.params.map((text) => ({ type: "text", text })),
              },
            ]
          : [],
    },
  };
}

export function buildTextPayload(to: string, body: string) {
  return {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: normalizeWaPhone(to),
    type: "text",
    text: { preview_url: false, body },
  };
}

/** True when `fromPhone` sent us a WhatsApp message within the last 24h. */
export async function withinServiceWindow(fromPhone: string): Promise<boolean> {
  try {
    const supabase = createServiceClient();
    const since = new Date(Date.now() - 24 * 3_600_000).toISOString();
    const { data } = await supabase
      .from("whatsapp_inbound")
      .select("id")
      .eq("from_phone", normalizeWaPhone(fromPhone))
      .gte("received_at", since)
      .limit(1);
    return (data?.length ?? 0) > 0;
  } catch (err) {
    logEvent("warn", "wa.window_check_failed", { error: String(err) });
    return false; // fail closed: no window → no free-form
  }
}

/** Map Meta error codes to clear reasons for notification_log. Never includes secrets. */
export function mapMetaError(status: number, code?: number, metaMessage?: string): string {
  if (code === 190 || status === 401) return "invalid_access_token";
  if (code === 131047 || code === 132000 || code === 132001 || code === 132005)
    return "template_not_approved";
  if (code === 131026 || code === 131050) return "recipient_not_on_whatsapp";
  if (code === 131049 || status === 429) return "rate_limited";
  if (code === 131031) return "recipient_not_opted_in";
  return `meta_error_${code ?? status}${metaMessage ? `: ${metaMessage.slice(0, 120)}` : ""}`;
}

/** Verify X-Hub-Signature-256: "sha256=" + HMAC_SHA256(appSecret, rawBody). */
export function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  appSecret: string,
): boolean {
  if (!signatureHeader?.startsWith("sha256=")) return false;
  const expected =
    "sha256=" + createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex");
  const a = Buffer.from(signatureHeader);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export class MetaWhatsApp implements Notifier {
  name = "meta";

  async send(msg: NotificationMessage): Promise<string | undefined> {
    const phoneNumberId = process.env.META_WA_PHONE_NUMBER_ID;
    const token = process.env.META_WA_ACCESS_TOKEN;
    const version = process.env.META_WA_API_VERSION ?? "v21.0";
    if (!phoneNumberId || !token) {
      throw new Error("META_WA_PHONE_NUMBER_ID / META_WA_ACCESS_TOKEN not configured");
    }

    const templateName = msg.templateName ?? process.env.META_WA_LEAD_TEMPLATE_NAME;
    let payload: Record<string, unknown>;

    if ((msg.templateParams || msg.templateName) && templateName) {
      payload = buildTemplatePayload({
        to: msg.to,
        templateName,
        language: msg.templateLanguage ?? process.env.META_WA_TEMPLATE_LANGUAGE ?? "en",
        params: msg.templateParams ?? [],
      });
    } else if (await withinServiceWindow(msg.to)) {
      payload = buildTextPayload(msg.to, msg.body);
    } else {
      throw new Error(
        "no approved template configured and recipient outside 24h window",
      );
    }

    const res = await fetch(
      `https://graph.facebook.com/${version}/${phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      },
    );

    const json = (await res.json().catch(() => ({}))) as {
      messages?: { id?: string }[];
      error?: { code?: number; message?: string };
    };

    if (!res.ok) {
      // Log the mapped reason only — never the token or full error payload.
      const reason = mapMetaError(res.status, json.error?.code, json.error?.message);
      logEvent("warn", "wa.meta_send_failed", { status: res.status, reason });
      throw new Error(reason);
    }

    return json.messages?.[0]?.id;
  }
}
