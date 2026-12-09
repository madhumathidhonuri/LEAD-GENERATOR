import { describe, it, expect } from "vitest";
import { createHmac } from "node:crypto";
import {
  normalizeWaPhone,
  buildTemplatePayload,
  buildTextPayload,
  mapMetaError,
  verifyWebhookSignature,
} from "@/lib/notify/meta";
import { leadTemplateParams, leadMessageBody } from "@/lib/notify/service";
import type { NotifiableLead } from "@/lib/notify/service";

const lead: NotifiableLead = {
  id: "abc-123",
  name: "Ravi Kumar",
  phone: "9876543210",
  city: "Hyderabad",
  state: "Telangana",
  vehicle_type: "truck",
  vehicle_count: 4,
  product_interest: "gps-tracker",
};

describe("normalizeWaPhone", () => {
  it("converts Indian numbers to international digits without +", () => {
    expect(normalizeWaPhone("9876543210")).toBe("919876543210");
    expect(normalizeWaPhone("+91 98765 43210")).toBe("919876543210");
    expect(normalizeWaPhone("09876543210")).toBe("919876543210");
  });
  it("keeps numbers that already have a country code", () => {
    expect(normalizeWaPhone("919876543210")).toBe("919876543210");
    expect(normalizeWaPhone("+971501234567")).toBe("971501234567");
  });
});

describe("buildTemplatePayload", () => {
  it("builds a Cloud API template body with ordered params", () => {
    const p = buildTemplatePayload({
      to: "9876543210",
      templateName: "new_lead_alert",
      language: "en",
      params: ["Ravi", "9876543210", "Hyderabad", "truck × 4", "gps-tracker", "https://x/admin/leads/1"],
    }) as {
      messaging_product: string;
      to: string;
      type: string;
      template: { name: string; language: { code: string }; components: { parameters: { text: string }[] }[] };
    };
    expect(p.messaging_product).toBe("whatsapp");
    expect(p.to).toBe("919876543210");
    expect(p.type).toBe("template");
    expect(p.template.name).toBe("new_lead_alert");
    expect(p.template.language.code).toBe("en");
    const texts = p.template.components[0].parameters.map((x) => x.text);
    expect(texts).toEqual([
      "Ravi", "9876543210", "Hyderabad", "truck × 4", "gps-tracker", "https://x/admin/leads/1",
    ]);
  });

  it("omits components when there are no params", () => {
    const p = buildTemplatePayload({ to: "919876543210", templateName: "t", language: "en", params: [] });
    expect(p.template.components).toEqual([]);
  });
});

describe("buildTextPayload", () => {
  it("builds a free-form text message", () => {
    const p = buildTextPayload("9876543210", "hello") as { type: string; to: string; text: { body: string } };
    expect(p.type).toBe("text");
    expect(p.to).toBe("919876543210");
    expect(p.text.body).toBe("hello");
  });
});

describe("leadTemplateParams", () => {
  it("orders params: name, phone, city, vehicle, interest, link", () => {
    const params = leadTemplateParams(lead);
    expect(params).toHaveLength(6);
    expect(params[0]).toBe("Ravi Kumar");
    expect(params[1]).toBe("9876543210");
    expect(params[2]).toBe("Hyderabad");
    expect(params[3]).toBe("truck × 4");
    expect(params[4]).toBe("gps-tracker");
    expect(params[5]).toContain("/admin/leads/abc-123");
    expect(leadMessageBody(lead)).toContain("Ravi Kumar");
  });
});

describe("mapMetaError", () => {
  it("maps common Meta errors to clear reasons", () => {
    expect(mapMetaError(401, 190)).toBe("invalid_access_token");
    expect(mapMetaError(400, 131047)).toBe("template_not_approved");
    expect(mapMetaError(400, 131026)).toBe("recipient_not_on_whatsapp");
    expect(mapMetaError(400, 131031)).toBe("recipient_not_opted_in");
    expect(mapMetaError(429, 130429)).toBe("rate_limited");
    expect(mapMetaError(500, 1)).toContain("meta_error_1");
  });
});

describe("verifyWebhookSignature", () => {
  const secret = "test-app-secret";
  const body = JSON.stringify({ entry: [] });
  const sig =
    "sha256=" + createHmac("sha256", secret).update(body, "utf8").digest("hex");

  it("accepts a valid signature", () => {
    expect(verifyWebhookSignature(body, sig, secret)).toBe(true);
  });
  it("rejects a bad/missing signature", () => {
    expect(verifyWebhookSignature(body, "sha256=deadbeef", secret)).toBe(false);
    expect(verifyWebhookSignature(body, null, secret)).toBe(false);
    expect(verifyWebhookSignature(body, sig, "wrong-secret")).toBe(false);
    expect(verifyWebhookSignature(body + " ", sig, secret)).toBe(false);
  });
});
