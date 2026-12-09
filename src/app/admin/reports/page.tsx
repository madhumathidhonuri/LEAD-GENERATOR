import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { buildReport, type ReportLead, type StatusEvent } from "@/lib/reports";
import { siteConfig } from "@/lib/site-config";

export const instant = false;

const MAX_ROWS = 5000;

function Table({ title, rows }: { title: string; rows: { name: string; count: number }[] }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-slate-400">No data yet.</p>
      ) : (
        <table className="mt-3 w-full text-sm">
          <tbody>
            {rows.map((r) => (
              <tr key={r.name} className="border-b border-slate-100 last:border-0">
                <td className="py-1.5 capitalize">{r.name}</td>
                <td className="py-1.5 text-right font-medium tabular-nums">{r.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export default async function AdminReportsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/admin/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name")
    .eq("id", user.id)
    .single();
  if (!profile) redirect("/admin/login");

  const { data: leads } = await supabase
    .from("leads")
    .select("id, status, source, state, city, utm_campaign, created_at, updated_at")
    .order("created_at", { ascending: false })
    .limit(MAX_ROWS);

  const leadIds = (leads ?? []).map((l) => l.id);
  const { data: history } = leadIds.length
    ? await supabase
        .from("lead_status_history")
        .select("lead_id, from_status, to_status, changed_at")
        .in("lead_id", leadIds)
    : { data: [] };

  const report = buildReport(
    (leads ?? []) as ReportLead[],
    (history ?? []) as StatusEvent[],
  );
  const truncated = (leads?.length ?? 0) >= MAX_ROWS;

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <Link href="/admin" className="text-sm text-blue-700 hover:underline">
        ← Back to pipeline
      </Link>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{siteConfig.companyName} — Reports</h1>
          <p className="text-sm text-slate-500">
            {profile.full_name ?? user.email} ({profile.role}) · {report.total} leads
            {truncated ? ` (latest ${MAX_ROWS} shown)` : ""}
          </p>
        </div>
        {profile.role === "admin" && (
          <Link
            href="/admin/settings"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50"
          >
            Staff & Coverage
          </Link>
        )}
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold">Pipeline funnel</h2>
          <ul className="mt-3 space-y-1.5">
            {report.funnel.map((f) => (
              <li key={f.name} className="flex items-center justify-between text-sm">
                <span className="capitalize">{f.name}</span>
                <span className="font-semibold tabular-nums">{f.count}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold">Avg time to first call</h2>
          <p className="mt-3 text-2xl font-bold tabular-nums">
            {report.avgHoursToFirstCall == null ? "n/a" : `${report.avgHoursToFirstCall}h`}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Time from creation to first status change out of &quot;new&quot;.
          </p>
        </section>
        <Table title="By source" rows={report.bySource} />
        <Table title="By state" rows={report.byState} />
        <Table title="Top cities" rows={report.byCity.slice(0, 10)} />
        <Table title="By campaign (UTM)" rows={report.byCampaign} />
      </div>

      <section className="mt-4 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold">Leads per day</h2>
        {report.perDay.length === 0 ? (
          <p className="mt-3 text-sm text-slate-400">No data yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="py-1.5 pr-4 font-medium">Date</th>
                  <th className="py-1.5 font-medium">Leads</th>
                </tr>
              </thead>
              <tbody>
                {[...report.perDay].reverse().map((d) => (
                  <tr key={d.day} className="border-b border-slate-100 last:border-0">
                    <td className="py-1.5 pr-4 tabular-nums">{d.day}</td>
                    <td className="py-1.5 tabular-nums">{d.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
