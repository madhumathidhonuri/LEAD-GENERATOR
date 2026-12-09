"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { LEAD_STATUSES } from "@/lib/lead-schema";

type Lead = {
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
  created_at: string;
};

type Profile = { id: string; full_name: string | null; role: string };

const statusColors: Record<string, string> = {
  new: "bg-blue-100 text-blue-800 border-blue-300",
  called: "bg-amber-100 text-amber-800 border-amber-300",
  demo: "bg-purple-100 text-purple-800 border-purple-300",
  quoted: "bg-cyan-100 text-cyan-800 border-cyan-300",
  installed: "bg-emerald-100 text-emerald-800 border-emerald-300",
  lost: "bg-slate-200 text-slate-600 border-slate-300",
};

const SOURCES = ["website", "calculator", "product-page", "area-page"];

export function KanbanBoard() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [live, setLive] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);

  // Filters
  const [fState, setFState] = useState("");
  const [fCity, setFCity] = useState("");
  const [fSource, setFSource] = useState("");
  const [fStatus, setFStatus] = useState("");
  const [fAssignee, setFAssignee] = useState("");
  const [fFrom, setFFrom] = useState("");
  const [fTo, setFTo] = useState("");

  useEffect(() => {
    const supabase = createClient();

    async function load() {
      const [{ data: leadData }, { data: profData }] = await Promise.all([
        supabase.from("leads").select("*").order("created_at", { ascending: false }).limit(500),
        supabase.from("profiles").select("id, full_name, role"),
      ]);
      if (leadData) setLeads(leadData as Lead[]);
      if (profData) setProfiles(profData as Profile[]);
      setLoading(false);
    }
    load();

    const channel = supabase
      .channel("leads-kanban")
      .on("postgres_changes", { event: "*", schema: "public", table: "leads" }, (payload) => {
        if (payload.eventType === "INSERT") {
          setLeads((p) => [payload.new as Lead, ...p]);
        } else if (payload.eventType === "UPDATE") {
          setLeads((p) => p.map((l) => (l.id === payload.new.id ? (payload.new as Lead) : l)));
        } else if (payload.eventType === "DELETE") {
          setLeads((p) => p.filter((l) => l.id !== payload.old.id));
        }
      })
      .subscribe((s) => setLive(s === "SUBSCRIBED"));

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const cities = useMemo(() => [...new Set(leads.map((l) => l.city))].sort(), [leads]);
  const assigneeName = (id: string | null) =>
    id ? (profiles.find((p) => p.id === id)?.full_name ?? "Staff") : "—";

  const filtered = useMemo(
    () =>
      leads.filter((l) => {
        if (fState && l.state !== fState) return false;
        if (fCity && l.city !== fCity) return false;
        if (fSource && l.source !== fSource) return false;
        if (fStatus && l.status !== fStatus) return false;
        if (fAssignee === "unassigned" && !l.unassigned) return false;
        if (fAssignee && fAssignee !== "unassigned" && l.assigned_to !== fAssignee) return false;
        if (fFrom && l.created_at < fFrom) return false;
        if (fTo && l.created_at > `${fTo}T23:59:59`) return false;
        return true;
      }),
    [leads, fState, fCity, fSource, fStatus, fAssignee, fFrom, fTo],
  );

  function exportCsv() {
    const header =
      "name,phone,city,state,vehicle_type,vehicle_count,product_interest,status,source,assigned_to,unassigned,created_at";
    const rows = filtered.map((l) =>
      [
        l.name,
        l.phone,
        l.city,
        l.state,
        l.vehicle_type,
        l.vehicle_count,
        l.product_interest,
        l.status,
        l.source,
        assigneeName(l.assigned_to),
        l.unassigned,
        l.created_at,
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(","),
    );
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `leads-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function moveLead(leadId: string, status: string) {
    const supabase = createClient();
    setLeads((p) => p.map((l) => (l.id === leadId ? { ...l, status } : l)));
    const { error } = await supabase.from("leads").update({ status }).eq("id", leadId);
    if (error) {
      console.error("Status update failed:", error);
      // Revert by refetching is complex; realtime UPDATE will correct if it succeeded elsewhere.
    }
  }

  if (loading) return <p className="text-slate-500">Loading leads…</p>;

  const inputCls = "rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm";

  return (
    <div>
      {/* Toolbar */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span
          className={`inline-block h-2.5 w-2.5 rounded-full ${live ? "bg-emerald-500" : "bg-slate-300"}`}
        />
        <span className="text-sm text-slate-500">
          {live ? "Live" : "Reconnecting…"} · {filtered.length} leads
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <select className={inputCls} value={fState} onChange={(e) => setFState(e.target.value)}>
            <option value="">All states</option>
            {["Telangana", "Tamil Nadu", "Andhra Pradesh"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select className={inputCls} value={fCity} onChange={(e) => setFCity(e.target.value)}>
            <option value="">All cities</option>
            {cities.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select className={inputCls} value={fSource} onChange={(e) => setFSource(e.target.value)}>
            <option value="">All sources</option>
            {SOURCES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select className={inputCls} value={fStatus} onChange={(e) => setFStatus(e.target.value)}>
            <option value="">All statuses</option>
            {LEAD_STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select
            className={inputCls}
            value={fAssignee}
            onChange={(e) => setFAssignee(e.target.value)}
          >
            <option value="">All assignees</option>
            <option value="unassigned">Unassigned</option>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name ?? p.id.slice(0, 8)}
              </option>
            ))}
          </select>
          <input
            type="date"
            className={inputCls}
            value={fFrom}
            onChange={(e) => setFFrom(e.target.value)}
          />
          <input
            type="date"
            className={inputCls}
            value={fTo}
            onChange={(e) => setFTo(e.target.value)}
          />
          <button
            onClick={exportCsv}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
          >
            Export CSV
          </button>
        </div>
      </div>

      {/* Kanban */}
      <div className="flex gap-4 overflow-x-auto pb-4">
        {LEAD_STATUSES.map((status) => {
          const cards = filtered.filter((l) => l.status === status);
          return (
            <div
              key={status}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (dragId) moveLead(dragId, status);
                setDragId(null);
              }}
              className="flex w-72 shrink-0 flex-col rounded-xl border border-slate-200 bg-slate-100"
            >
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5">
                <h3 className="text-sm font-semibold capitalize">{status}</h3>
                <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium">
                  {cards.length}
                </span>
              </div>
              <div className="flex-1 space-y-2 overflow-y-auto p-2" style={{ maxHeight: "65vh" }}>
                {cards.map((lead) => (
                  <Link
                    key={lead.id}
                    href={`/admin/leads/${lead.id}`}
                    draggable
                    onDragStart={() => setDragId(lead.id)}
                    onDragEnd={() => setDragId(null)}
                    className={`block cursor-grab rounded-lg border bg-white p-3 text-sm shadow-sm transition hover:shadow ${statusColors[lead.status] ?? ""} active:cursor-grabbing`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold">{lead.name}</p>
                      {lead.unassigned && (
                        <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                          UNASSIGNED
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-slate-600">{lead.phone}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {lead.city}, {lead.state} · {lead.vehicle_type} × {lead.vehicle_count}
                    </p>
                    <div className="mt-2 flex items-center justify-between text-xs text-slate-400">
                      <span>{lead.source}</span>
                      <span>{assigneeName(lead.assigned_to)}</span>
                    </div>
                  </Link>
                ))}
                {cards.length === 0 && (
                  <p className="p-3 text-center text-xs text-slate-400">Drop leads here</p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
