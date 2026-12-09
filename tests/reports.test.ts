import { describe, expect, it } from "vitest";
import { buildReport, hoursToFirstCall, type ReportLead, type StatusEvent } from "@/lib/reports";

function lead(partial: Partial<ReportLead> & { id: string }): ReportLead {
  return {
    status: "new",
    source: "website",
    state: "Telangana",
    city: "Hyderabad",
    utm_campaign: null,
    created_at: "2025-01-10T10:00:00Z",
    updated_at: "2025-01-10T10:00:00Z",
    ...partial,
  };
}

describe("buildReport", () => {
  it("returns empty report for no leads", () => {
    const r = buildReport([]);
    expect(r.total).toBe(0);
    expect(r.avgHoursToFirstCall).toBeNull();
    expect(hoursToFirstCall([], [])).toEqual([]);
    expect(r.funnel).toEqual([]);
  });

  it("groups by day, source, state, city and campaign", () => {
    const r = buildReport([
      lead({ id: "1", source: "calculator", utm_campaign: "diwali", city: "Vizag", state: "Andhra Pradesh" }),
      lead({ id: "2", source: "calculator", city: "Chennai", state: "Tamil Nadu", created_at: "2025-01-11T09:00:00Z" }),
      lead({ id: "3", source: "website" }),
    ]);
    expect(r.total).toBe(3);
    expect(r.bySource.find((s) => s.name === "calculator")?.count).toBe(2);
    expect(r.byState).toHaveLength(3);
    expect(r.byCity.find((c) => c.name === "Vizag")?.count).toBe(1);
    expect(r.byCampaign).toEqual([{ name: "diwali", count: 1 }]);
    expect(r.perDay).toEqual([
      { day: "2025-01-10", count: 2 },
      { day: "2025-01-11", count: 1 },
    ]);
  });

  it("builds funnel in pipeline order", () => {
    const r = buildReport([
      lead({ id: "1", status: "quoted" }),
      lead({ id: "2", status: "new" }),
      lead({ id: "3", status: "lost" }),
    ]);
    expect(r.funnel.map((f) => f.name)).toEqual(["new", "quoted", "lost"]);
    expect(r.funnel.find((f) => f.name === "quoted")?.count).toBe(1);
  });

  it("averages hours to first call from status history only", () => {
    const leads = [
      lead({ id: "1", status: "called", created_at: "2025-01-01T00:00:00Z" }),
      lead({ id: "2", status: "demo", created_at: "2025-01-01T00:00:00Z" }),
      lead({ id: "3", status: "new", created_at: "2025-01-01T00:00:00Z" }),
      lead({ id: "4", status: "new", created_at: "2025-01-01T00:00:00Z" }), // no history
    ];
    const history: StatusEvent[] = [
      // INSERT row (from_status null) — must be ignored
      { lead_id: "1", from_status: null, to_status: "new", changed_at: "2025-01-01T00:00:00Z" },
      { lead_id: "1", from_status: "new", to_status: "called", changed_at: "2025-01-01T02:00:00Z" },
      { lead_id: "2", from_status: null, to_status: "new", changed_at: "2025-01-01T00:00:00Z" },
      { lead_id: "2", from_status: "new", to_status: "called", changed_at: "2025-01-01T03:00:00Z" },
      { lead_id: "2", from_status: "called", to_status: "demo", changed_at: "2025-01-01T05:00:00Z" },
    ];
    const r = buildReport(leads, history);
    // lead1: 2h, lead2: first exit = 3h (not the later demo hop), lead3/4 excluded
    expect(r.avgHoursToFirstCall).toBe(2.5);
  });

  it("returns n/a (null) when no lead has history", () => {
    const r = buildReport([lead({ id: "1", status: "called" })], []);
    expect(r.avgHoursToFirstCall).toBeNull();
  });
});
