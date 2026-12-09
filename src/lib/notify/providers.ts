import { MetaWhatsApp } from "./meta";

/**
 * Outbound notification providers.
 * WhatsApp: NOTIFY_WHATSAPP_PROVIDER=mock|gupshup|twilio|meta
 * SMS:      NOTIFY_SMS_PROVIDER=mock|twilio
 * Email:    NOTIFY_EMAIL_PROVIDER=mock|resend
 * Defaults to mock (console) — safe for local dev.
 */

export type NotifyChannel = "whatsapp" | "sms" | "email";

export interface NotificationMessage {
  channel: NotifyChannel;
  to: string;
  body: string;
  subject?: string;
  /** Ordered template body params (WhatsApp template messages). */
  templateParams?: string[];
  /** Override the default lead-alert template (e.g. customer confirmation). */
  templateName?: string;
  templateLanguage?: string;
}

export interface Notifier {
  name: string;
  /** Returns the provider message ID when available (e.g. WhatsApp wamid). */
  send(msg: NotificationMessage): Promise<string | undefined>;
}

class MockNotifier implements Notifier {
  constructor(public name = "mock") {}
  async send(msg: NotificationMessage): Promise<string | undefined> {
    console.log(`[notify:${this.name}] ${msg.channel} → ${msg.to}\n${msg.body}`);
    return undefined;
  }
}

class GupshupWhatsApp implements Notifier {
  name = "gupshup";
  constructor(
    private apiKey: string,
    private appName: string,
    private source: string,
  ) {}
  async send(msg: NotificationMessage): Promise<string | undefined> {
    const res = await fetch(`https://api.gupshup.io/wa/api/v1/msg`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: this.apiKey,
      },
      body: JSON.stringify({
        channel: "whatsapp",
        source: this.source,
        destination: msg.to.replace(/^\+/, ""),
        message: msg.body,
        "src.name": this.appName,
      }),
    });
    if (!res.ok) throw new Error(`Gupshup failed: ${res.status}`);
    return undefined;
  }
}

class TwilioMessenger implements Notifier {
  name = "twilio";
  constructor(
    private sid: string,
    private token: string,
    private from: string,
  ) {}
  async send(msg: NotificationMessage): Promise<string | undefined> {
    // WhatsApp uses the whatsapp: prefix on both To and From.
    const prefix = msg.channel === "whatsapp" ? "whatsapp:" : "";
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${this.sid}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${this.sid}:${this.token}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          To: `${prefix}${msg.to}`,
          From: `${prefix}${this.from}`,
          Body: msg.body,
        }),
      },
    );
    if (!res.ok) throw new Error(`Twilio failed: ${res.status}`);
    return undefined;
  }
}

class ResendEmail implements Notifier {
  name = "resend";
  constructor(
    private apiKey: string,
    private from: string,
  ) {}
  async send(msg: NotificationMessage): Promise<string | undefined> {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: this.from,
        to: [msg.to],
        subject: msg.subject ?? "New lead",
        text: msg.body,
      }),
    });
    if (!res.ok) throw new Error(`Resend failed: ${res.status}`);
    return undefined;
  }
}

function twilio(): TwilioMessenger {
  return new TwilioMessenger(
    process.env.TWILIO_ACCOUNT_SID ?? "",
    process.env.TWILIO_AUTH_TOKEN ?? "",
    process.env.TWILIO_FROM_NUMBER ?? "",
  );
}

export function getNotifier(channel: NotifyChannel): Notifier {
  if (channel === "whatsapp") {
    switch (process.env.NOTIFY_WHATSAPP_PROVIDER) {
      case "gupshup":
        return new GupshupWhatsApp(
          process.env.GUPSHUP_API_KEY ?? "",
          process.env.GUPSHUP_APP_NAME ?? "",
          process.env.GUPSHUP_SOURCE ?? "",
        );
      case "twilio":
        return twilio();
      case "meta":
        return new MetaWhatsApp();
      default:
        return new MockNotifier("whatsapp");
    }
  }
  if (channel === "sms") {
    return process.env.NOTIFY_SMS_PROVIDER === "twilio" ? twilio() : new MockNotifier("sms");
  }
  // email
  return process.env.NOTIFY_EMAIL_PROVIDER === "resend"
    ? new ResendEmail(process.env.RESEND_API_KEY ?? "", process.env.NOTIFY_FROM_EMAIL ?? "")
    : new MockNotifier("email");
}
