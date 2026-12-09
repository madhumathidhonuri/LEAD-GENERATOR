"use client";

import { useEffect, useState } from "react";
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
  created_at: string;
};

const statusColors: Record<string, string> = {
  new: "bg-blue-100 text-blue-800",
  called: "bg-amber-100 text-amber-800",
  demo: "bg-purple-100 text-purple-800",
  quoted: "bg-cyan-100 text-cyan-800",
  installed: "bg-emerald-100 text-emerald-800",
  lost: "bg-slate-200 text-slate-600",
};

export function LeadList() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const supabase = createClient();

    async function load() {
      const { data, error } = await supabase
        .from("leads")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200);

      if (!error && data) setLeads(data as Lead[]);
      setLoading(false);
    }

    load();

    const channel = supabase
      .channel("leads-realtime")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "leads" }, (payload) => {
        setLeads((prev) => [payload.new as Lead, ...prev]);
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "leads" }, (payload) => {
        setLeads((prev) => prev.map((l) => (l.id === payload.new.id ? (payload.new as Lead) : l)));
      })
      .subscribe((status) => setLive(status === "SUBSCRIBED"));

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  if (loading) {
    return <p className="text-slate-500">Loading leads…</p>;
  }

  return (
    <div>
      <div className="mb-4 flex items-center gap-2 text-sm">
        <span
          className={`inline-block h-2.5 w-2.5 rounded-full ${live ? "bg-emerald-500" : "bg-slate-300"}`}
        />
        <span className="text-slate-500">
          {live ? "Live — new leads appear instantly" : "Reconnecting…"}
        </span>
        <span className="ml-auto text-slate-500">{leads.length} leads</span>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Phone</th>
              <th className="px-4 py-3">City / State</th>
              <th className="px-4 py-3">Vehicle</th>
              <th className="px-4 py-3">Interest</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Received</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {leads.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                  No leads yet.
                </td>
              </tr>
            )}
            {leads.map((lead) => (
              <tr key={lead.id} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-medium">{lead.name}</td>
                <td className="px-4 py-3">{lead.phone}</td>
                <td className="px-4 py-3">
                  {lead.city}, {lead.state}
                </td>
                <td className="px-4 py-3">
                  {lead.vehicle_type} × {lead.vehicle_count}
                </td>
                <td className="px-4 py-3">{lead.product_interest}</td>
                <td className="px-4 py-3">
                  <StatusBadge status={lead.status} />
                </td>
                <td className="px-4 py-3 text-slate-500">
                  {new Date(lead.created_at).toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-400">Statuses: {LEAD_STATUSES.join(", ")}</p>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${statusColors[status] ?? "bg-slate-100 text-slate-700"}`}
    >
      {status}
    </span>
  );
}
