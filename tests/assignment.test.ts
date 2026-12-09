import { describe, it, expect } from "vitest";
import { pickAssignee } from "@/lib/assignment";

describe("pickAssignee (round-robin)", () => {
  it("returns null for no candidates", () => {
    expect(pickAssignee([])).toBeNull();
  });
  it("picks the only candidate", () => {
    expect(pickAssignee([{ profile_id: "a", last_lead_assigned_at: null }])).toBe("a");
  });
  it("prefers never-assigned staff", () => {
    const r = pickAssignee([
      { profile_id: "old", last_lead_assigned_at: "2026-01-01T00:00:00Z" },
      { profile_id: "new", last_lead_assigned_at: null },
    ]);
    expect(r).toBe("new");
  });
  it("picks least-recently-assigned for round-robin", () => {
    const r = pickAssignee([
      { profile_id: "recent", last_lead_assigned_at: "2026-12-09T10:00:00Z" },
      { profile_id: "older", last_lead_assigned_at: "2026-12-01T10:00:00Z" },
    ]);
    expect(r).toBe("older");
  });
});
