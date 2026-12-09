import { describe, expect, it } from "vitest";
import { buildReport, type ReportLead } from "@/lib/reports";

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

  it("averages hours to first call for progressed leads only", () => {
    const r = buildReport([
      lead({ id: "1", status: "called", created_at: "2025-01-01T00:00:00Z", updated_at: "2025-01-01T02:00:00Z" }),
      lead({ id: "2", status: "demo", created_at: "2025-01-01T00:00:00Z", updated_at: "2025-01-01T04:00:00Z" }),
      lead({ id: "3", status: "new", created_at: "2025-01-01T00:00:00Z", updated_at: "2025-01-01T10:00:00Z" }),
    ]);
    expect(r.avgHoursToFirstCall).toBe(3); // (2 + 4) / 2, 'new' excluded
  });
});
