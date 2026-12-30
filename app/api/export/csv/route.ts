import { runSequentially } from "@/lib/async";
import { fetchAllRows } from "@/lib/paged-query";
import { chunkValues } from "@/lib/postgrest-limits";
import { NextResponse, type NextRequest } from "next/server";
import { toCsv } from "@/lib/csv";
import { fetchPrivacySafeRows } from "@/lib/export";
import { exportError, recordExport, resolveExportContext } from "@/lib/export-route";

/**
 * Download a privacy-safe CSV report: merchant, amount, date, category only.
 * No balances, account numbers, masks, tokens, or provider identifiers. The
 * merchant column is the user's own transaction text and is exported verbatim,
 * so it is privacy-safe in the sense of carrying no account or provider
 * identity - not in the sense of being anonymous. Intended for the user to feed to
 * an external AI. Gated by the profile's ai_export_enabled setting (the data
 * contract lives in lib/export.ts, shared with the JSON export).
 */
export async function GET(request: NextRequest) {
  const context = await resolveExportContext(request, "export:rows");
  if (context instanceof NextResponse) return context;
  const { userId, supabase } = context;

  try {
    const result = await fetchPrivacySafeRows(supabase, userId);
    if (!result.allowed) {
      return NextResponse.json(
        { error: "Data export is disabled in your settings." },
        { status: 403 },
      );
    }

    // Tax season preset (6.4): only transactions the user tagged "tax" in
    // the ledger editor. Same privacy contract. Both queries filter user_id
    // explicitly — on the API-token path `supabase` is the service client,
    // which bypasses RLS, so leaning on RLS here would leak across users.
    const scope = request.nextUrl.searchParams.get("scope");
    let exportRows = result.rows;
    if (scope === "tax") {
      const tagged = await fetchAllRows<{ transaction_id: string }>((from, to) =>
        supabase
          .from("transaction_annotations")
          .select("transaction_id")
          .eq("user_id", userId)
          .contains("tags", ["tax"])
          .order("transaction_id")
          .range(from, to),
      );
      const taxTxns: Array<{ date: string; amount: unknown; merchant_name: unknown; name: unknown; pfc_primary: unknown }> = [];
      // The ids travel in the request URL, so a full year of tags must be split.
      await runSequentially(chunkValues(tagged.map((r) => r.transaction_id)), async (ids) => {
        const { data, error: taxError } = await supabase
          .from("transactions")
          .select("date, amount, merchant_name, name, pfc_primary")
          .eq("user_id", userId)
          .in("id", ids)
          .order("date");
        if (taxError) throw taxError;
        taxTxns.push(...(data ?? []));
      });
      taxTxns.sort((a, b) => a.date.localeCompare(b.date));
      exportRows = taxTxns.map((t) => ({
        date: t.date,
        merchant: (t.merchant_name ?? t.name ?? "Unknown") as string,
        amount: Number(t.amount),
        category: (t.pfc_primary ?? "UNCATEGORIZED") as string,
      }));
    }

    const rows = exportRows.map((r) => [r.date, r.merchant, r.amount, r.category]);
    const csv = toCsv(["date", "merchant", "amount", "category"], rows);

    await recordExport({ request, userId, format: "csv", rowCount: rows.length });

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="fundflow-${request.nextUrl.searchParams.get("scope") === "tax" ? "tax" : "transactions"}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return exportError("export.csv", error);
  }
}
