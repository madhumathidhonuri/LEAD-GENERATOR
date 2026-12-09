import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { logEvent } from "@/lib/log";

/**
 * DELETE /api/admin/leads/[id]
 * Data-erasure endpoint: deletes a lead (notes/followups/queue cascade)
 * and writes an audit_log entry. Admin only — enforced by RLS
 * (leads_admin_delete) plus an explicit role check here.
 */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  if (profile?.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Snapshot minimal info for the audit entry before deleting.
  const { data: lead } = await supabase
    .from("leads")
    .select("id, name, phone, city, state")
    .eq("id", id)
    .single();

  const { error: delError } = await supabase.from("leads").delete().eq("id", id);
  if (delError) {
    logEvent("error", "admin.lead_delete_failed", { leadId: id, error: delError.message });
    return NextResponse.json({ error: "Could not delete lead." }, { status: 500 });
  }

  await supabase.from("audit_log").insert({
    actor_id: user.id,
    action: "lead.delete",
    entity: "lead",
    entity_id: id,
    metadata: lead ? { name: lead.name, phone: lead.phone, city: lead.city, state: lead.state } : null,
  });

  logEvent("info", "admin.lead_deleted", { leadId: id, actorId: user.id });
  return NextResponse.json({ ok: true });
}
