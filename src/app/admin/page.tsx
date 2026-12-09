import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { KanbanBoard } from "@/components/kanban-board";
import { siteConfig } from "@/lib/site-config";
import Link from "next/link";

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
    <main className="px-4 py-8">
      <div className="mx-auto mb-6 flex max-w-[1600px] flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{siteConfig.companyName} — Pipeline</h1>
          <p className="text-sm text-slate-500">
            {profile?.full_name ?? user.email} ({profile?.role ?? "staff"}) · drag cards to change
            status
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/admin/reports"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50"
          >
            Reports
          </Link>
          {profile?.role === "admin" && (
            <Link
              href="/admin/settings"
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50"
            >
              Staff & Coverage
            </Link>
          )}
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
      </div>
      <div className="mx-auto max-w-[1600px]">
        <KanbanBoard />
      </div>
    </main>
  );
}
