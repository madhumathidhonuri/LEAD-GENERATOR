/**
 * Report aggregation over lead rows. Pure functions — unit-tested.
 * "Avg time to first call" = time from lead creation to the first
 * lead_status_history transition out of 'new' (written by DB trigger).
 * Leads without history are excluded; the metric is null → "n/a".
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

export interface StatusEvent {
  lead_id: string;
  from_status: string | null;
  to_status: string;
  changed_at: string;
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

/**
 * First transition out of 'new' per lead → hours since created_at.
 * The INSERT-time history row has from_status NULL; real transitions have
 * from_status='new'.
 */
export function hoursToFirstCall(
  leads: ReportLead[],
  history: StatusEvent[],
): { hours: number; leadId: string }[] {
  const byLead = new Map<string, StatusEvent[]>();
  for (const h of history) {
    const arr = byLead.get(h.lead_id) ?? [];
    arr.push(h);
    byLead.set(h.lead_id, arr);
  }
  const out: { hours: number; leadId: string }[] = [];
  for (const lead of leads) {
    const events = (byLead.get(lead.id) ?? [])
      .filter((e) => e.from_status === "new")
      .sort((a, b) => Date.parse(a.changed_at) - Date.parse(b.changed_at));
    const first = events[0];
    if (!first) continue;
    const hours = (Date.parse(first.changed_at) - Date.parse(lead.created_at)) / 3_600_000;
    if (hours >= 0) out.push({ hours, leadId: lead.id });
  }
  return out;
}

export function buildReport(leads: ReportLead[], history: StatusEvent[] = []): ReportData {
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

  const transitions = hoursToFirstCall(leads, history);
  const avgHoursToFirstCall =
    transitions.length > 0
      ? Math.round(
          (transitions.reduce((a, t) => a + t.hours, 0) / transitions.length) * 10,
        ) / 10
      : null;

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
