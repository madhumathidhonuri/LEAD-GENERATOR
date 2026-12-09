import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { LeadDetail } from "@/components/lead-detail";
import { siteConfig } from "@/lib/site-config";

export const instant = false;

export default async function LeadDetailPage({ params }: PageProps<"/admin/leads/[id]">) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/admin/login");

  const { data: lead } = await supabase.from("leads").select("*").eq("id", id).single();
  if (!lead) redirect("/admin");

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <Link href="/admin" className="text-sm text-blue-700 hover:underline">
        ← Back to pipeline
      </Link>
      <h1 className="mt-3 text-2xl font-bold">{siteConfig.companyName} — Lead</h1>
      <LeadDetail leadId={id} />
    </main>
  );
}
