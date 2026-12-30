import { NextResponse, type NextRequest } from "next/server";
import { getClientIp, writeAudit } from "@/lib/audit";
import { trainLocalBayes, type CategorizationRow } from "@/lib/bayes-categorizer";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { errorResponse, requireUser } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";
import { fetchAllRows } from "@/lib/paged-query";

const TRAINING_LIMIT = 5_000;

export async function POST(request: NextRequest) {
  if (!isFeatureEnabled("bayesCategorization")) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const auth = await requireUser();
  if (auth instanceof NextResponse) return auth;
  if (!(await checkRateLimit(`categorization:bayes:${auth.user.id}`, 5, 3600))) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  try {
    // Both reads page. A missing annotation here is not a cosmetic gap: the row
    // would look uncategorized and the write below would replace the user's own
    // category with a guess.
    const [transactions, annotations] = await Promise.all([
      fetchAllRows<{ id: string; merchant_name: string | null; name: string | null; pfc_primary: string | null }>((from, to) =>
        auth.supabase
          .from("transactions")
          .select("id,merchant_name,name,pfc_primary")
          .eq("user_id", auth.user.id)
          .order("date", { ascending: false })
          .order("id")
          .range(from, to),
      { maxRows: TRAINING_LIMIT }),
      fetchAllRows<{ transaction_id: string; display_category: string | null }>((from, to) =>
        auth.supabase
          .from("transaction_annotations")
          .select("transaction_id,display_category")
          .eq("user_id", auth.user.id)
          .order("transaction_id")
          .range(from, to),
      ),
    ]);
    const overrides = new Map(annotations.map((row) => [row.transaction_id, row.display_category]));
    const rows: CategorizationRow[] = transactions.map((row) => ({
      id: row.id,
      merchant: row.merchant_name,
      name: row.name,
      category: overrides.get(row.id) ?? row.pfc_primary,
    }));
    const result = trainLocalBayes(rows);
    if (!result.eligible || result.suggestions.length === 0) return NextResponse.json(result);
    const writes = result.suggestions.map((suggestion) => ({
      user_id: auth.user.id,
      transaction_id: suggestion.transactionId,
      display_category: suggestion.category,
      classification_source: "bayes" as const,
    }));
    const { error: writeError } = await auth.supabase.from("transaction_annotations").upsert(writes, { onConflict: "user_id,transaction_id", defaultToNull: false });
    if (writeError) throw writeError;
    await writeAudit({ userId: auth.user.id, action: "bayes_categorization_applied", metadata: { count: writes.length }, ip: getClientIp(request) });
    return NextResponse.json({ ...result, applied: writes.length });
  } catch (error) {
    return errorResponse("categorization.bayes", error);
  }
}
