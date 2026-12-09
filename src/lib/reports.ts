/**
 * Report aggregation over lead rows. Pure functions — unit-tested.
 * "Avg time to first call" is approximated as updated_at - created_at for
 * leads that have moved past 'new' (no per-status timestamp exists yet).
 */

export interface ReportLead {
  id: string;
  status: string;
  source: string;
  state: string;
  city: string;
  utm_campaign: string | null;
  created_at: string;
  updated_at: string;
}

export interface DayCount {
  day: string; // YYYY-MM-DD
  count: number;
}

export interface NamedCount {
  name: string;
  count: number;
}

export interface ReportData {
  total: number;
  perDay: DayCount[];
  bySource: NamedCount[];
  byState: NamedCount[];
  byCity: NamedCount[];
  byCampaign: NamedCount[];
  funnel: NamedCount[]; // ordered by pipeline stage
  avgHoursToFirstCall: number | null;
}

const FUNNEL_ORDER = ["new", "called", "demo", "quoted", "installed", "lost"];

function tally(rows: ReportLead[], key: (l: ReportLead) => string | null): NamedCount[] {
  const m = new Map<string, number>();
  for (const r of rows) {
    const k = key(r);
    if (k == null || k === "") continue;
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export function buildReport(leads: ReportLead[]): ReportData {
  const days = new Map<string, number>();
  for (const l of leads) {
    const day = l.created_at.slice(0, 10);
    days.set(day, (days.get(day) ?? 0) + 1);
  }
  const perDay = [...days.entries()]
    .map(([day, count]) => ({ day, count }))
    .sort((a, b) => a.day.localeCompare(b.day));

  const funnel = FUNNEL_ORDER.map((s) => ({
    name: s,
    count: leads.filter((l) => l.status === s).length,
  })).filter((f) => f.count > 0);

  // Leads past 'new': first status change approximated by updated_at.
  const progressed = leads.filter((l) => l.status !== "new");
  let avgHoursToFirstCall: number | null = null;
  if (progressed.length > 0) {
    const hours = progressed.map(
      (l) => (Date.parse(l.updated_at) - Date.parse(l.created_at)) / 3_600_000,
    );
    avgHoursToFirstCall =
      Math.round((hours.reduce((a, b) => a + b, 0) / hours.length) * 10) / 10;
  }

  return {
    total: leads.length,
    perDay,
    bySource: tally(leads, (l) => l.source),
    byState: tally(leads, (l) => l.state),
    byCity: tally(leads, (l) => l.city),
    byCampaign: tally(leads, (l) => l.utm_campaign),
    funnel,
    avgHoursToFirstCall,
  };
}
