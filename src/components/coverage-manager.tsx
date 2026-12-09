"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { STATES } from "@/lib/lead-schema";

type Profile = {
  id: string;
  full_name: string | null;
  role: string;
  phone: string | null;
  notification_prefs: { whatsapp?: boolean; sms?: boolean; email?: boolean } | null;
};

type Coverage = { profile_id: string; state: string; city: string | null };

const inputCls =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600";

export function CoverageManager() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [coverage, setCoverage] = useState<Coverage[]>([]);
  const [loading, setLoading] = useState(true);
  const [selProfile, setSelProfile] = useState("");
  const [selState, setSelState] = useState("");
  const [selCity, setSelCity] = useState("");

  useEffect(() => {
    const supabase = createClient();
    Promise.all([
      supabase.from("profiles").select("id, full_name, role, phone, notification_prefs"),
      supabase.from("staff_coverage").select("profile_id, state, city"),
    ]).then(([p, c]) => {
      setProfiles((p.data as Profile[]) ?? []);
      setCoverage((c.data as Coverage[]) ?? []);
      setLoading(false);
    });
  }, []);

  const sales = profiles.filter((p) => p.role === "sales");

  async function addCoverage() {
    if (!selProfile || !selState) return;
    const supabase = createClient();
    const { error } = await supabase.from("staff_coverage").insert({
      profile_id: selProfile,
      state: selState,
      city: selCity.trim() || null,
    });
    if (!error) {
      setCoverage((p) => [
        ...p,
        { profile_id: selProfile, state: selState, city: selCity.trim() || null },
      ]);
      setSelCity("");
    }
  }

  async function removeCoverage(c: Coverage) {
    const supabase = createClient();
    await supabase
      .from("staff_coverage")
      .delete()
      .eq("profile_id", c.profile_id)
      .eq("state", c.state)
      .is("city", c.city === null ? null : c.city);
    setCoverage((p) =>
      p.filter((x) => !(x.profile_id === c.profile_id && x.state === c.state && x.city === c.city)),
    );
  }

  async function updatePhone(id: string, phone: string) {
    const supabase = createClient();
    await supabase
      .from("profiles")
      .update({ phone: phone || null })
      .eq("id", id);
    setProfiles((p) => p.map((x) => (x.id === id ? { ...x, phone: phone || null } : x)));
  }

  async function togglePref(id: string, channel: "whatsapp" | "sms" | "email") {
    const supabase = createClient();
    const prof = profiles.find((p) => p.id === id);
    const prefs = {
      ...(prof?.notification_prefs ?? {}),
      [channel]: !(prof?.notification_prefs?.[channel] ?? true),
    };
    await supabase.from("profiles").update({ notification_prefs: prefs }).eq("id", id);
    setProfiles((p) => p.map((x) => (x.id === id ? { ...x, notification_prefs: prefs } : x)));
  }

  if (loading) return <p className="mt-6 text-slate-500">Loading…</p>;

  const nameOf = (id: string) => profiles.find((p) => p.id === id)?.full_name ?? id.slice(0, 8);

  return (
    <div className="mt-6 space-y-8">
      {/* Staff table */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <h2 className="border-b border-slate-200 px-5 py-3 font-semibold">Staff</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-2">Name</th>
                <th className="px-5 py-2">Role</th>
                <th className="px-5 py-2">Alert phone</th>
                <th className="px-5 py-2">Notify via</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {profiles.map((p) => (
                <tr key={p.id}>
                  <td className="px-5 py-2.5 font-medium">{p.full_name ?? "—"}</td>
                  <td className="px-5 py-2.5 capitalize">{p.role}</td>
                  <td className="px-5 py-2.5">
                    <input
                      defaultValue={p.phone ?? ""}
                      placeholder="+91…"
                      className={`${inputCls} w-36`}
                      onBlur={(e) => updatePhone(p.id, e.target.value.trim())}
                    />
                  </td>
                  <td className="px-5 py-2.5">
                    <div className="flex gap-2 text-xs">
                      {(["whatsapp", "sms", "email"] as const).map((ch) => (
                        <label key={ch} className="flex items-center gap-1">
                          <input
                            type="checkbox"
                            checked={p.notification_prefs?.[ch] ?? true}
                            onChange={() => togglePref(p.id, ch)}
                            className="accent-blue-700"
                          />
                          {ch}
                        </label>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Coverage */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold">Add coverage</h2>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <select
            className={inputCls}
            value={selProfile}
            onChange={(e) => setSelProfile(e.target.value)}
          >
            <option value="">Salesperson…</option>
            {sales.map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name ?? p.id.slice(0, 8)}
              </option>
            ))}
          </select>
          <select
            className={inputCls}
            value={selState}
            onChange={(e) => setSelState(e.target.value)}
          >
            <option value="">State…</option>
            {STATES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <input
            className={inputCls}
            placeholder="City (blank = whole state)"
            value={selCity}
            onChange={(e) => setSelCity(e.target.value)}
          />
          <button
            onClick={addCoverage}
            disabled={!selProfile || !selState}
            className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-600 disabled:opacity-50"
          >
            Add
          </button>
        </div>

        <ul className="mt-5 divide-y divide-slate-100">
          {coverage.map((c, i) => (
            <li key={i} className="flex items-center justify-between py-2.5 text-sm">
              <span>
                <strong>{nameOf(c.profile_id)}</strong> covers <strong>{c.city ?? "all of"}</strong>{" "}
                {c.state}
              </span>
              <button
                onClick={() => removeCoverage(c)}
                className="text-xs text-red-600 hover:underline"
              >
                Remove
              </button>
            </li>
          ))}
          {coverage.length === 0 && (
            <li className="py-3 text-sm text-slate-400">
              No coverage configured — leads will fall back to the admin (flagged unassigned).
            </li>
          )}
        </ul>
      </section>
    </div>
  );
}
