import { NextResponse, type NextRequest } from "next/server";
import { removeItemAtPlaid } from "@/lib/plaid-item-removal";
import { requireUser, errorResponse, badRequest } from "@/lib/http";
import { listItemsForRemoval, setItemStatus } from "@/lib/plaid-service";
import { createServiceClient } from "@/lib/supabase/service";
import { writeAudit, getClientIp } from "@/lib/audit";
import { logError } from "@/lib/log";
import { checkRateLimit } from "@/lib/rate-limit";
import { MAX_STEP_UP_ATTEMPTS_PER_HOUR, verifyStepUp } from "@/lib/step-up";
import { chunkArray, runSequentially } from "@/lib/async";

/**
 * User-controlled account deletion. Removes all Plaid items at Plaid, then
 * deletes the auth user, which cascades to profiles and every user-owned table.
 *
 * ADDING A USER-OWNED TABLE? This route needs no edit, but the new table only
 * gets erased if its owner column is declared
 * `user_id uuid not null references auth.users (id) on delete cascade`.
 * A table that references profiles, or omits the cascade, silently survives
 * account deletion. Sibling checklists: app/api/export/takeout/route.ts and
 * app/api/cron/backup/route.ts. Account balance snapshots cascade through
 * user_id and through both account_id and manual_account_id source records.
 */
async function removeUserPlaidItems(userId: string): Promise<{ removed: number; failed: number }> {
  const items = await listItemsForRemoval(userId);
  if (items.length === 0) return { removed: 0, failed: 0 };
  const outcomes = await Promise.all(
    items.map(async (item) => {
      try {
        await removeItemAtPlaid(item);
        await setItemStatus(userId, item.id, "disconnected");
        return true;
      } catch (error) {
        logError("account.delete.itemRemove", error);
        return false;
      }
    }),
  );
  const removed = outcomes.filter(Boolean).length;
  return { removed, failed: outcomes.length - removed };
}

async function listAllBucketFiles(
  bucket: {
    list: (
      path?: string,
      options?: {
        limit?: number;
        offset?: number;
        sortBy?: { column: "name" | "updated_at" | "created_at"; order: "asc" | "desc" };
      },
    ) => Promise<{ data: Array<{ name: string; id?: string | null }> | null; error?: unknown }>;
  },
  folder: string,
): Promise<Array<{ name: string; id?: string | null }>> {
  const files: Array<{ name: string; id?: string | null }> = [];
  const limit = 1000;
  let offset = 0;
  while (true) {
    const { data, error } = await bucket.list(folder, {
      limit,
      offset,
      sortBy: { column: "name", order: "asc" },
    });
    if (error) throw error;
    const batch = data ?? [];
    if (batch.length === 0) break;
    files.push(...batch);
    if (batch.length < limit) break;
    offset += batch.length;
  }
  return files;
}

async function listReceiptRows(
  service: ReturnType<typeof createServiceClient>,
  userId: string,
): Promise<unknown[]> {
  const rows: unknown[] = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await service
      .from("receipts")
      .select("storage_path")
      .eq("user_id", userId)
      .order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    const batch = (data ?? []) as unknown[];
    rows.push(...batch);
    if (batch.length < pageSize) break;
  }
  return rows;
}

async function removeBucketPaths(
  bucket: { remove: (paths: string[]) => Promise<{ error: unknown }> },
  paths: string[],
): Promise<number> {
  let removedCount = 0;
  await runSequentially(chunkArray(paths, 1000), async (chunk) => {
    const { error } = await bucket.remove(chunk);
    if (error) throw error;
    removedCount += chunk.length;
  });
  return removedCount;
}

async function cleanupAvatarStorage(
  service: ReturnType<typeof createServiceClient>,
  userId: string,
): Promise<number> {
  try {
    const avatarBucket = service.storage.from("avatars");
    if (!avatarBucket?.list || !avatarBucket?.remove) {
      throw new Error("Avatar storage cleanup unavailable");
    }
    const avatarFiles = await listAllBucketFiles(avatarBucket, userId);
    if (avatarFiles.length === 0) return 0;
    const paths = avatarFiles.map((f: { name: string }) => `${userId}/${f.name}`);
    return await removeBucketPaths(avatarBucket, paths);
  } catch (err) {
    logError("account.delete.avatarCleanup", err);
    throw err;
  }
}

function collectReceiptPaths(
  receiptRows: unknown,
  receiptFiles: unknown,
  userId: string,
): string[] {
  const paths = new Set<string>();
  if (Array.isArray(receiptRows)) {
    for (const row of receiptRows) {
      if (
        row?.storage_path &&
        typeof row.storage_path === "string" &&
        row.storage_path.startsWith(`${userId}/`)
      ) {
        paths.add(row.storage_path);
      }
    }
  }
  if (Array.isArray(receiptFiles)) {
    for (const f of receiptFiles) {
      if (f?.name && typeof f.name === "string") {
        paths.add(`${userId}/${f.name}`);
      }
    }
  }
  return Array.from(paths);
}

async function cleanupReceiptStorage(
  service: ReturnType<typeof createServiceClient>,
  userId: string,
): Promise<number> {
  try {
    const receiptBucket = service.storage.from("receipts");
    if (!receiptBucket?.list || !receiptBucket?.remove) {
      throw new Error("Receipt storage cleanup unavailable");
    }
    const receiptRows = await listReceiptRows(service, userId);
    const receiptFiles = await listAllBucketFiles(receiptBucket, userId);
    const paths = collectReceiptPaths(receiptRows, receiptFiles, userId);
    if (paths.length === 0) return 0;
    return await removeBucketPaths(receiptBucket, paths);
  } catch (err) {
    logError("account.delete.receiptCleanup", err);
    throw err;
  }
}

/** Statement objects nest as {user}/{source}/{account}/{month}/{id}.pdf. */
const STATEMENT_FOLDER_DEPTH = 3;

async function listNestedBucketPaths(
  bucket: Parameters<typeof listAllBucketFiles>[0],
  folder: string,
  depth: number,
): Promise<string[]> {
  const entries = (await listAllBucketFiles(bucket, folder))
    .filter((entry) => typeof entry?.name === "string" && entry.name.length > 0);
  // Storage lists a folder as an entry whose id is null.
  const files = entries.filter((entry) => entry.id !== null).map((entry) => `${folder}/${entry.name}`);
  const folders = depth < STATEMENT_FOLDER_DEPTH ? entries.filter((entry) => entry.id === null) : [];
  const nested = await Promise.all(
    folders.map((entry) => listNestedBucketPaths(bucket, `${folder}/${entry.name}`, depth + 1)),
  );
  return [...files, ...nested.flat()];
}

/**
 * Bank statement PDFs are not erased by the auth-user cascade, so remove every
 * object under the user's folder, including any whose row is already gone.
 */
async function cleanupStatementStorage(
  service: ReturnType<typeof createServiceClient>,
  userId: string,
): Promise<number> {
  try {
    const statementBucket = service.storage.from("statements");
    if (!statementBucket?.list || !statementBucket?.remove) {
      throw new Error("Statement storage cleanup unavailable");
    }
    const paths = await listNestedBucketPaths(statementBucket, userId, 0);
    if (paths.length === 0) return 0;
    return await removeBucketPaths(statementBucket, paths);
  } catch (err) {
    logError("account.delete.statementCleanup", err);
    throw err;
  }
}

async function cleanupUserStorageObjects(
  service: ReturnType<typeof createServiceClient>,
  userId: string,
): Promise<number> {
  if (!service.storage?.from) {
    throw new Error("User storage cleanup unavailable");
  }
  const avatars = await cleanupAvatarStorage(service, userId);
  const receipts = await cleanupReceiptStorage(service, userId);
  const statements = await cleanupStatementStorage(service, userId);
  return avatars + receipts + statements;
}

export async function DELETE(request: NextRequest) {
  const auth = await requireUser();
  if (auth instanceof NextResponse) return auth;
  const { user, supabase } = auth;

  const allowed = await checkRateLimit(
    `account-delete:${user.id}`,
    MAX_STEP_UP_ATTEMPTS_PER_HOUR,
    3600,
    { failClosed: true },
  );
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many attempts. Please wait a while." },
      { status: 429 },
    );
  }

  try {
    const body = await request.json().catch(() => null);
    const code = body?.code as unknown;
    if (typeof code !== "string" || code.length === 0) {
      return badRequest("A verification code is required.");
    }
    const stepUpOk = await verifyStepUp(supabase, user, code);
    if (!stepUpOk) {
      await writeAudit({
        userId: user.id,
        action: "account_delete_failed",
        metadata: { reason: "step_up_failed" },
        ip: getClientIp(request),
      });
      return NextResponse.json(
        { error: "Verification failed. Try again." },
        { status: 401 },
      );
    }

    const service = createServiceClient();
    const { removed: itemsRemoved, failed: itemsFailed } = await removeUserPlaidItems(user.id);
    if (itemsFailed > 0) {
      await writeAudit({
        userId: user.id,
        action: "account_delete_failed",
        metadata: {
          reason: "plaid_cleanup_failed",
          items_removed: itemsRemoved,
          items_failed: itemsFailed,
          storage_objects_removed: 0,
        },
        ip: getClientIp(request),
      });
      return NextResponse.json(
        { error: "Some bank connections could not be removed. Try again." },
        { status: 503 },
      );
    }
    const storageRemoved = await cleanupUserStorageObjects(service, user.id);
    // Deleting the auth user cascades to all user-owned rows.
    const { error } = await service.auth.admin.deleteUser(user.id);
    if (error) {
      await writeAudit({
        userId: user.id,
        action: "account_delete_failed",
        metadata: {
          reason: "auth_delete_failed",
          items_removed: itemsRemoved,
          items_failed: itemsFailed,
          storage_objects_removed: storageRemoved,
        },
        ip: getClientIp(request),
      });
      throw error;
    }

    await writeAudit({
      userId: null,
      action: "account_delete",
      metadata: {
        deleted_user_id: user.id,
        items_removed: itemsRemoved,
        items_failed: itemsFailed,
        storage_objects_removed: storageRemoved,
      },
      ip: getClientIp(request),
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse("account.delete", error);
  }
}
