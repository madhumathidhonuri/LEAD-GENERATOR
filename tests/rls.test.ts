import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const sql = readFileSync(
  path.resolve(__dirname, "../supabase/migrations/0003_otp_assignment_notifications.sql"),
  "utf8",
);

describe("RLS policies (migration 0003)", () => {
  it("scopes lead select to admins or assigned staff", () => {
    expect(sql).toContain("leads_select_scoped");
    expect(sql).toContain("assigned_to = auth.uid()");
    expect(sql).toContain("public.is_admin()");
  });
  it("lets sales update only their own assigned leads", () => {
    expect(sql).toContain("leads_sales_update_own");
  });
  it("scopes notes and followups to visible leads", () => {
    expect(sql).toContain("lead_notes_select_scoped");
    expect(sql).toContain("lead_followups_select_scoped");
  });
  it("denies anon/authenticated access to otp_codes (no policies)", () => {
    expect(sql).toContain("alter table public.otp_codes enable row level security");
    expect(sql).not.toMatch(/policy.*on public\.otp_codes/i);
  });
  it("admin-manages staff_coverage", () => {
    expect(sql).toContain("coverage_admin_all");
  });
});
