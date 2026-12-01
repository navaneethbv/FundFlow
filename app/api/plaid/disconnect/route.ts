import { NextResponse, type NextRequest } from "next/server";
import { removeItemAtPlaid } from "@/lib/plaid-item-removal";
import { errorResponse } from "@/lib/http";
import { requireOwnedItem } from "@/lib/plaid-item-route";
import { createServiceClient } from "@/lib/supabase/service";
import { writeAudit, getClientIp } from "@/lib/audit";
import { invalidateDashboardCache } from "@/lib/dashboard-cache";
import { logError } from "@/lib/log";

const QUERY_CHUNK_SIZE = 150;
const STORAGE_REMOVE_CHUNK_SIZE = 100;

function chunkList<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

/**
 * Remove statement PDFs belonging to this item's accounts from the private
 * `statements` bucket before deleting the `plaid_items` row (whose FK cascade
 * removes `account_statements` metadata rows but cannot erase Storage objects).
 */
async function cleanupItemStatementStorage(
  supabase: ReturnType<typeof createServiceClient>,
  userId: string,
  itemId: string,
): Promise<void> {
  const { data: accounts, error: accountsError } = await supabase
    .from("accounts")
    .select("id")
    .eq("plaid_item_id", itemId)
    .eq("user_id", userId);
  if (accountsError) throw accountsError;

  const accountIds = ((accounts ?? []) as Array<{ id?: unknown }>)
    .map((row) => row.id)
    .filter((id): id is string => typeof id === "string" && id.length > 0);
  if (accountIds.length === 0) return;

  const statementBatches = await Promise.all(
    chunkList(accountIds, QUERY_CHUNK_SIZE).map(async (idChunk) => {
      const { data, error } = await supabase
        .from("account_statements")
        .select("storage_path")
        .eq("user_id", userId)
        .in("account_id", idChunk);
      if (error) throw error;
      return (data ?? []) as Array<{ storage_path?: unknown }>;
    }),
  );

  const storagePaths = [
    ...new Set(
      statementBatches
        .flat()
        .map((row) => row.storage_path)
        .filter((path): path is string => typeof path === "string" && path.length > 0),
    ),
  ];
  if (storagePaths.length === 0) return;

  const bucket = supabase.storage?.from("statements");
  if (!bucket?.remove) {
    throw new Error("Statement storage cleanup unavailable");
  }
  const results = await Promise.all(
    chunkList(storagePaths, STORAGE_REMOVE_CHUNK_SIZE).map((pathChunk) =>
      bucket.remove(pathChunk),
    ),
  );
  for (const result of results) {
    if (result.error) throw result.error;
  }
}

/**
 * Disconnect a bank: remove the item at Plaid, erase statement PDFs for its
 * accounts from Storage, then delete the local item and all data derived from
 * it (accounts, transactions, recurring, and statement rows cascade via FK).
 */
export async function POST(request: NextRequest) {
  try {
    const owned = await requireOwnedItem(request, {
      rateLimitKey: (userId) => `disconnect:${userId}`,
    });
    if (!owned.ok) return owned.response;
    const { user, item } = owned;

    if (item.status !== "disconnected") {
      try {
        await removeItemAtPlaid(item);
      } catch (error) {
        logError("plaid.disconnect.itemRemove", error);
        return NextResponse.json({ error: "The bank connection could not be removed. Try again." }, { status: 503 });
      }
    }

    const supabase = createServiceClient();
    await cleanupItemStatementStorage(supabase, user.id, item.id);

    const { error } = await supabase
      .from("plaid_items")
      .delete()
      .eq("id", item.id)
      .eq("user_id", user.id);
    if (error) throw error;

    invalidateDashboardCache(user.id);
    await writeAudit({
      userId: user.id,
      action: "plaid_disconnect",
      metadata: { institution_name: item.institution_name },
      ip: getClientIp(request),
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse("plaid.disconnect", error);
  }
}
