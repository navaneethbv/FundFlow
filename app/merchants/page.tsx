import { notFound } from "next/navigation";
import AppShell from "@/components/shell/AppShell";
import PageHeader from "@/components/shell/PageHeader";
import MerchantDirectory from "@/components/merchants/MerchantDirectory";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { buildMerchantDirectory, type MerchantSourceRow } from "@/lib/merchant-directory";
import { fetchAllRows } from "@/lib/paged-query";
import { createClient } from "@/lib/supabase/server";

const MERCHANT_SOURCE_LIMIT = 5_000;

export const dynamic = "force-dynamic";
export const metadata = { title: "Merchants" };

export default async function MerchantsPage() {
  if (!isFeatureEnabled("merchantsPage")) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) notFound();
  const [transactions, aliasResult] = await Promise.all([
    fetchAllRows<MerchantSourceRow>((from, to) =>
      supabase.from("transactions").select("id,merchant_name,name,amount,date,pfc_primary").eq("user_id", user.id)
        .order("date", { ascending: false }).order("id").range(from, to),
    { maxRows: MERCHANT_SOURCE_LIMIT }),
    supabase.from("merchant_aliases").select("source_merchant,target_merchant").eq("user_id", user.id).limit(1000),
  ]);
  if (aliasResult.error) throw aliasResult.error;
  const aliases = new Map((aliasResult.data ?? []).map((row) => [String(row.source_merchant).toLowerCase(), String(row.target_merchant)]));
  return <AppShell active="transactions" email={user.email}><PageHeader title="Merchants" /><MerchantDirectory initialRows={buildMerchantDirectory(transactions, aliases)} /></AppShell>;
}
