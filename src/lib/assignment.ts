/**
 * Auto-assignment logic.
 * pickAssignee is pure (unit-tested); assignLead does the DB work.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export interface AssigneeCandidate {
  profile_id: string;
  /** ISO timestamp of last lead assignment; null = never assigned (highest priority). */
  last_lead_assigned_at: string | null;
}

/**
 * Round-robin: prefer the candidate assigned longest ago (nulls first).
 * Input order doesn't matter.
 */
export function pickAssignee(candidates: AssigneeCandidate[]): string | null {
  if (candidates.length === 0) return null;
  const sorted = [...candidates].sort((a, b) => {
    if (a.last_lead_assigned_at === null && b.last_lead_assigned_at === null) return 0;
    if (a.last_lead_assigned_at === null) return -1;
    if (b.last_lead_assigned_at === null) return 1;
    return a.last_lead_assigned_at.localeCompare(b.last_lead_assigned_at);
  });
  return sorted[0].profile_id;
}

export interface LeadForAssignment {
  id: string;
  state: string;
  city: string;
}

export interface AssignmentResult {
  assignedTo: string | null;
  unassigned: boolean;
}

/**
 * Assign a lead: city coverage → state coverage → admin fallback (flagged unassigned).
 * Uses the service-role client (bypasses RLS).
 */
export async function assignLead(
  supabase: SupabaseClient,
  lead: LeadForAssignment,
): Promise<AssignmentResult> {
  // Coverage rows matching state, split into city-exact and state-wide.
  const { data: coverage } = await supabase
    .from("staff_coverage")
    .select("profile_id, city, profiles!inner(id, role, last_lead_assigned_at)")
    .eq("state", lead.state)
    .eq("profiles.role", "sales");

  const rows = (coverage ?? []) as unknown as {
    profile_id: string;
    city: string | null;
    profiles: { id: string; last_lead_assigned_at: string | null };
  }[];

  const cityMatches = rows.filter(
    (r) => r.city && r.city.toLowerCase() === lead.city.toLowerCase(),
  );
  const stateMatches = rows.filter((r) => !r.city);

  const candidates: AssigneeCandidate[] = (cityMatches.length ? cityMatches : stateMatches).map(
    (r) => ({
      profile_id: r.profile_id,
      last_lead_assigned_at: r.profiles.last_lead_assigned_at,
    }),
  );

  let assigneeId = pickAssignee(candidates);
  let unassigned = false;

  if (!assigneeId) {
    // Fallback: first admin, flagged unassigned.
    const { data: admin } = await supabase
      .from("profiles")
      .select("id")
      .eq("role", "admin")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    assigneeId = admin?.id ?? null;
    unassigned = true;
  }

  if (!assigneeId) return { assignedTo: null, unassigned: true };

  await supabase.from("leads").update({ assigned_to: assigneeId, unassigned }).eq("id", lead.id);

  await supabase
    .from("profiles")
    .update({ last_lead_assigned_at: new Date().toISOString() })
    .eq("id", assigneeId);

  return { assignedTo: assigneeId, unassigned };
}
