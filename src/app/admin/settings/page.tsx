import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { CoverageManager } from "@/components/coverage-manager";
import { siteConfig } from "@/lib/site-config";

export const instant = false;

export default async function AdminSettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/admin/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profile?.role !== "admin") redirect("/admin");

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <Link href="/admin" className="text-sm text-blue-700 hover:underline">
        ← Back to pipeline
      </Link>
      <h1 className="mt-3 text-2xl font-bold">{siteConfig.companyName} — Staff & Coverage</h1>
      <p className="mt-1 text-sm text-slate-500">
        Manage which states/cities each salesperson covers. New verified leads are auto-assigned by
        coverage, round-robin.
      </p>
      <CoverageManager />
    </main>
  );
}
