import { describe, it, expect, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { POST } from "@/app/api/cron/process-notifications/route";

const sql = readFileSync(
  path.resolve(__dirname, "../supabase/migrations/0005_status_history_whatsapp.sql"),
  "utf8",
);

describe("migration 0005 structure", () => {
  it("creates lead_status_history with a trigger on status changes", () => {
    expect(sql).toContain("create table if not exists public.lead_status_history");
    expect(sql).toContain("create trigger leads_status_history");
    expect(sql).toContain("after insert or update of status on public.leads");
  });
  it("creates whatsapp_inbound for the 24h window", () => {
    expect(sql).toContain("create table if not exists public.whatsapp_inbound");
    expect(sql).toContain("provider_message_id");
  });
});

describe("cron route auth (fail closed)", () => {
  afterEach(() => {
    delete process.env.CRON_SECRET;
  });

  it("returns 500 and processes nothing when CRON_SECRET is unset", async () => {
    delete process.env.CRON_SECRET;
    const res = await POST(new Request("http://localhost/api/cron/process-notifications"));
    expect(res.status).toBe(500);
  });

  it("rejects requests without the Bearer token", async () => {
    process.env.CRON_SECRET = "s3cret";
    const res = await POST(new Request("http://localhost/api/cron/process-notifications"));
    expect(res.status).toBe(401);
  });

  it("rejects a wrong Bearer token", async () => {
    process.env.CRON_SECRET = "s3cret";
    const res = await POST(
      new Request("http://localhost/api/cron/process-notifications", {
        headers: { authorization: "Bearer wrong" },
      }),
    );
    expect(res.status).toBe(401);
  });
});
