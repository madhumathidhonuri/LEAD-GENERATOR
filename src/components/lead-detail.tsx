"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { LEAD_STATUSES } from "@/lib/lead-schema";
import { trackEvent } from "@/lib/analytics";

type Lead = Record<string, unknown> & {
  id: string;
  name: string;
  phone: string;
  city: string;
  state: string;
  vehicle_type: string;
  vehicle_count: number;
  product_interest: string;
  status: string;
  source: string;
  assigned_to: string | null;
  unassigned: boolean;
  verified_at: string | null;
  phone_verified: boolean;
  created_at: string;
  utm_source: string | null;
  landing_page: string | null;
};

type Note = {
  id: string;
  body: string;
  created_at: string;
  profiles?: { full_name: string | null } | null;
};
type Followup = { id: string; scheduled_at: string; note: string | null; done: boolean };
type Profile = { id: string; full_name: string | null; role: string };

const inputCls =
  "w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100";

export function LeadDetail({ leadId }: { leadId: string }) {
  const [lead, setLead] = useState<Lead | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [followups, setFollowups] = useState<Followup[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [noteBody, setNoteBody] = useState("");
  const [fuDate, setFuDate] = useState("");
  const [fuNote, setFuNote] = useState("");
  const [me, setMe] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const supabase = createClient();

    async function load() {
      const [
        {
          data: { user },
        },
        { data: l },
        { data: n },
        { data: f },
        { data: p },
      ] = await Promise.all([
        supabase.auth.getUser(),
        supabase.from("leads").select("*").eq("id", leadId).single(),
        supabase
          .from("lead_notes")
          .select("*, profiles(full_name)")
          .eq("lead_id", leadId)
          .order("created_at", { ascending: false }),
        supabase
          .from("lead_followups")
          .select("*")
          .eq("lead_id", leadId)
          .order("scheduled_at", { ascending: true }),
        supabase.from("profiles").select("id, full_name, role"),
      ]);
      setMe(user?.id ?? null);
      if (l) setLead(l as Lead);
      setNotes((n as Note[]) ?? []);
      setFollowups((f as Followup[]) ?? []);
      setProfiles((p as Profile[]) ?? []);
    }
    load();

    const channel = supabase
      .channel(`lead-${leadId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "leads", filter: `id=eq.${leadId}` },
        (payload) => {
          if (payload.eventType === "UPDATE") setLead(payload.new as Lead);
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [leadId]);

  if (!lead) return <p className="mt-6 text-slate-500">Loading…</p>;

  const supabase = createClient();
  const waDigits = lead.phone.replace(/\D/g, "");

  async function updateStatus(status: string) {
    setLead({ ...lead!, status });
    await supabase.from("leads").update({ status }).eq("id", leadId);
  }

  async function assignTo(profileId: string) {
    await supabase
      .from("leads")
      .update({ assigned_to: profileId || null })
      .eq("id", leadId);
    setLead({ ...lead!, assigned_to: profileId || null });
  }

  async function addNote() {
    if (!noteBody.trim() || !me) return;
    const { data } = await supabase
      .from("lead_notes")
      .insert({ lead_id: leadId, author_id: me, body: noteBody.trim() })
      .select("*, profiles(full_name)")
      .single();
    if (data) setNotes((p) => [data as Note, ...p]);
    setNoteBody("");
  }

  async function addFollowup() {
    if (!fuDate) return;
    const { data } = await supabase
      .from("lead_followups")
      .insert({
        lead_id: leadId,
        scheduled_at: new Date(fuDate).toISOString(),
        note: fuNote || null,
      })
      .select()
      .single();
    if (data) setFollowups((p) => [...p, data as Followup]);
    setFuDate("");
    setFuNote("");
  }

  async function toggleFollowup(f: Followup) {
    await supabase.from("lead_followups").update({ done: !f.done }).eq("id", f.id);
    setFollowups((p) => p.map((x) => (x.id === f.id ? { ...x, done: !x.done } : x)));
  }

  const myRole = profiles.find((p) => p.id === me)?.role;

  async function deleteLead() {
    if (!window.confirm("Delete this lead and all its notes? This cannot be undone.")) return;
    setDeleting(true);
    const res = await fetch(`/api/admin/leads/${leadId}`, { method: "DELETE" });
    if (res.ok) router.push("/admin");
    else {
      alert("Delete failed.");
      setDeleting(false);
    }
  }

  const field = (label: string, value: React.ReactNode) => (
    <div>
      <dt className="text-xs font-medium tracking-wide text-slate-500 uppercase">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium">{value}</dd>
    </div>
  );

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-3">
      {/* Main column */}
      <div className="space-y-6 lg:col-span-2">
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-lg font-bold">{lead.name}</h2>
            {lead.unassigned && (
              <span className="rounded bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700">
                UNASSIGNED
              </span>
            )}
            {lead.phone_verified && (
              <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">
                OTP verified
              </span>
            )}
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
            {field("Phone", lead.phone)}
            {field("Location", `${lead.city}, ${lead.state}`)}
            {field("Vehicle", `${lead.vehicle_type} × ${lead.vehicle_count}`)}
            {field("Interest", lead.product_interest)}
            {field("Source", lead.source)}
            {field("Received", new Date(lead.created_at).toLocaleString())}
            {field(
              "UTM",
              lead.utm_source
                ? `${lead.utm_source}${lead.utm_campaign ? ` / ${lead.utm_campaign}` : ""}`
                : "—",
            )}
            {field("Landing", lead.landing_page ?? "—")}
          </dl>
          <div className="mt-5 flex flex-wrap gap-2">
            <a
              href={`tel:${lead.phone}`}
              onClick={() => trackEvent("call_click", { location: "admin" })}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500"
            >
              📞 Call
            </a>
            <a
              href={`https://wa.me/${waDigits}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackEvent("whatsapp_click", { location: "admin" })}
              className="rounded-lg bg-[#25D366] px-4 py-2 text-sm font-semibold text-white hover:brightness-95"
            >
              WhatsApp
            </a>
            {myRole === "admin" && (
              <button
                onClick={deleteLead}
                disabled={deleting}
                className="rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
              >
                {deleting ? "Deleting…" : "Delete lead"}
              </button>
            )}
          </div>
        </section>

        {/* Status + assignment */}
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h3 className="font-semibold">Pipeline</h3>
          <div className="mt-3 flex flex-wrap gap-2">
            {LEAD_STATUSES.map((s) => (
              <button
                key={s}
                onClick={() => updateStatus(s)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold capitalize transition ${
                  lead.status === s
                    ? "bg-blue-700 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
          <div className="mt-4">
            <label className="text-sm font-medium">Assigned to</label>
            <select
              className={`${inputCls} mt-1 max-w-xs`}
              value={lead.assigned_to ?? ""}
              onChange={(e) => assignTo(e.target.value)}
            >
              <option value="">Unassigned</option>
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name ?? p.id.slice(0, 8)} ({p.role})
                </option>
              ))}
            </select>
          </div>
        </section>

        {/* Notes */}
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h3 className="font-semibold">Notes</h3>
          <div className="mt-3 flex gap-2">
            <input
              value={noteBody}
              onChange={(e) => setNoteBody(e.target.value)}
              placeholder="Add a note…"
              className={inputCls}
            />
            <button
              onClick={addNote}
              className="shrink-0 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-600"
            >
              Add
            </button>
          </div>
          <ul className="mt-4 space-y-3">
            {notes.map((n) => (
              <li key={n.id} className="rounded-lg bg-slate-50 p-3 text-sm">
                <p>{n.body}</p>
                <p className="mt-1 text-xs text-slate-400">
                  {n.profiles?.full_name ?? "Staff"} · {new Date(n.created_at).toLocaleString()}
                </p>
              </li>
            ))}
            {notes.length === 0 && <li className="text-sm text-slate-400">No notes yet.</li>}
          </ul>
        </section>
      </div>

      {/* Follow-ups column */}
      <section className="h-fit rounded-xl border border-slate-200 bg-white p-6">
        <h3 className="font-semibold">Follow-ups</h3>
        <div className="mt-3 space-y-2">
          <input
            type="datetime-local"
            value={fuDate}
            onChange={(e) => setFuDate(e.target.value)}
            className={inputCls}
          />
          <input
            value={fuNote}
            onChange={(e) => setFuNote(e.target.value)}
            placeholder="Note (optional)"
            className={inputCls}
          />
          <button
            onClick={addFollowup}
            className="w-full rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-600"
          >
            Schedule
          </button>
        </div>
        <ul className="mt-4 space-y-2">
          {followups.map((f) => (
            <li
              key={f.id}
              className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${
                f.done ? "border-slate-200 bg-slate-50 opacity-60" : "border-blue-200 bg-blue-50"
              }`}
            >
              <input
                type="checkbox"
                checked={f.done}
                onChange={() => toggleFollowup(f)}
                className="mt-1 accent-blue-700"
              />
              <div>
                <p className={f.done ? "line-through" : "font-medium"}>
                  {new Date(f.scheduled_at).toLocaleString()}
                </p>
                {f.note && <p className="text-xs text-slate-500">{f.note}</p>}
              </div>
            </li>
          ))}
          {followups.length === 0 && <li className="text-sm text-slate-400">None scheduled.</li>}
        </ul>
      </section>
    </div>
  );
}
