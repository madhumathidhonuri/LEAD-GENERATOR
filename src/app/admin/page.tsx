import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { LeadList } from "@/components/admin-lead-list";
import { siteConfig } from "@/lib/site-config";

// Admin requires request-time auth — opt out of prerendering under Cache Components.
export const instant = false;

export default async function AdminPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/admin/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name")
    .eq("id", user.id)
    .single();

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{siteConfig.companyName} — Leads</h1>
          <p className="text-sm text-slate-500">
            Signed in as {profile?.full_name ?? user.email} ({profile?.role ?? "staff"})
          </p>
        </div>
        <form
          action={async () => {
            "use server";
            const s = await createClient();
            await s.auth.signOut();
            redirect("/admin/login");
          }}
        >
          <button className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50">
            Sign out
          </button>
        </form>
      </div>
      <LeadList />
    </main>
  );
}
