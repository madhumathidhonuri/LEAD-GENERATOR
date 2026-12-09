/**
 * Integration tests against a real Supabase instance.
 *
 * Setup (one-time):
 *   1. Install Docker Desktop, then run `supabase start` in the repo root
 *      and apply migrations (`supabase db reset` runs supabase/migrations/*).
 *   2. `supabase status` prints the local API URL and keys. Export:
 *        SUPABASE_INTEGRATION_URL=http://127.0.0.1:54321
 *        SUPABASE_INTEGRATION_ANON_KEY=<local anon key>
 *        SUPABASE_INTEGRATION_SERVICE_ROLE_KEY=<local service key>
 *   3. Run: npm test
 *
 * Tests SKIP automatically when the env vars are not set, so `npm test`
 * stays green without a database.
 */
import { describe, expect, it, beforeAll } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const URL = process.env.SUPABASE_INTEGRATION_URL;
const ANON = process.env.SUPABASE_INTEGRATION_ANON_KEY;
const SERVICE = process.env.SUPABASE_INTEGRATION_SERVICE_ROLE_KEY;
const RUN = Boolean(URL && ANON && SERVICE);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any>;

const stamp = Date.now();
const ADMIN_EMAIL = `it-admin-${stamp}@test.local`;
const SALES_EMAIL = `it-sales-${stamp}@test.local`;
const PASSWORD = "TestPass123!";

let admin: Db;
let salesId = "";
let adminId = "";
let adminLeadId = "";
let salesLeadId = "";

const d = RUN ? describe : describe.skip;

d("supabase integration (RLS, assignment inputs, rate limit)", () => {
  beforeAll(async () => {
    admin = createClient(URL!, SERVICE!, { auth: { persistSession: false } });

    for (const [email, role] of [
      [ADMIN_EMAIL, "admin"],
      [SALES_EMAIL, "sales"],
    ] as const) {
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password: PASSWORD,
        email_confirm: true,
      });
      if (error) throw error;
      await admin.from("profiles").update({ role }).eq("id", data.user.id);
      if (role === "admin") adminId = data.user.id;
      else salesId = data.user.id;
    }
  });

  it("sales sees only own leads; admin sees all", async () => {
    const mkLead = (name: string, assignee: string, city: string, state: string) =>
      admin
        .from("leads")
        .insert({
          name, phone: "9999900011", city, state,
          vehicle_type: "truck", vehicle_count: 2,
          product_interest: "gps-tracker", assigned_to: assignee,
        })
        .select("id")
        .single();

    adminLeadId = (await mkLead("IT Admin Lead", adminId, "Hyderabad", "Telangana")).data!.id;
    salesLeadId = (await mkLead("IT Sales Lead", salesId, "Chennai", "Tamil Nadu")).data!.id;

    const sales = createClient(URL!, ANON!, { auth: { persistSession: false } });
    const { error: authErr } = await sales.auth.signInWithPassword({
      email: SALES_EMAIL, password: PASSWORD,
    });
    expect(authErr).toBeNull();

    const { data: visible } = await sales.from("leads").select("id");
    const ids = (visible ?? []).map((r: { id: string }) => r.id);
    expect(ids).toContain(salesLeadId);
    expect(ids).not.toContain(adminLeadId);

    const adminClient = createClient(URL!, ANON!, { auth: { persistSession: false } });
    await adminClient.auth.signInWithPassword({ email: ADMIN_EMAIL, password: PASSWORD });
    const { data: adminVisible } = await adminClient.from("leads").select("id");
    const adminIds = (adminVisible ?? []).map((r: { id: string }) => r.id);
    expect(adminIds).toContain(adminLeadId);
    expect(adminIds).toContain(salesLeadId);
  });

  it("anon role has no direct table access", async () => {
    const anon = createClient(URL!, ANON!, { auth: { persistSession: false } });
    const { data, error } = await anon.from("leads").select("id").limit(1);
    expect(error).not.toBeNull();
    expect(data ?? []).toHaveLength(0);
  });

  it("rate_limit_hit RPC throttles repeated hits", async () => {
    const key = `it-test:${stamp}`;
    const call = () =>
      admin.rpc("rate_limit_hit", { p_key: key, p_window_seconds: 60, p_max: 2 });
    const r1 = await call();
    const r2 = await call();
    const r3 = await call();
    // returns table → data is an array of rows
    const allowed = (r: typeof r1) => (r.data as { allowed: boolean }[] | null)?.[0]?.allowed;
    expect(allowed(r1)).toBe(true);
    expect(allowed(r2)).toBe(true);
    expect(allowed(r3)).toBe(false);
  });
});
