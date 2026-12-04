import "server-only";
import { processRuleAutomation } from "@/lib/compound-rule-service";
import { brokenBankDetails, brokenBankSubjectKey, isPlaidReconnectWarning, requiresPlaidUserAction } from "@/lib/plaid-item-health";
import type { Transaction, RemovedTransaction, AccountBase } from "plaid/legacy";
import { getPlaidClient } from "@/lib/plaid";
import { createServiceClient } from "@/lib/supabase/service";
import {
  decryptItemTokenAndUpgrade,
  upsertAccounts,
  getAccountIdMap,
  clearItemRepairCursor,
  completeItemCursor,
  updateItemRepairCursor,
  setItemStatus,
  listActiveItems,
} from "@/lib/plaid-service";
import type { PlaidItemRow } from "@/lib/types";
import { logError } from "@/lib/log";
import { createNotification, createNotificationsBatch, type NotificationCandidate } from "@/lib/notifications";
import { invalidateDashboardCache } from "@/lib/dashboard-cache";
import { formatCurrency } from "@/lib/format";
import { addDays } from "@/lib/date-utils";
import { dateKeyInTimezone } from "@/lib/report-period";
import {
  recordCursorAttempt,
  recordCursorSuccess,
  recordCursorPartialSuccess,
  recordCursorFailure,
} from "@/lib/cursor-health";
import { REPAIR_MAX_PAGES } from "@/lib/repair";
import { isFeatureEnabled } from "@/lib/feature-flags";

export interface SyncResult {
  added: number;
  modified: number;
  removed: number;
}

/**
 * How long a crashed run's `syncing_at` claim is honored before another run
 * may reclaim the item. Long enough that a slow sync finishes well inside it,
 * short enough that a crashed run doesn't stall the item for long.
 */
const STALE_SYNC_SECONDS = 5 * 60;
const ROUTINE_SYNC_BUDGET_MS = 180_000;

const NOOP_RESULT: SyncResult = { added: 0, modified: 0, removed: 0 };
/** The claim could not be checked, as distinct from another run holding it. */
const CLAIM_UNAVAILABLE_RESULT: SyncResult = { added: 0, modified: 0, removed: 0 };

function mapTransactionRow(
  userId: string,
  accountDbId: string,
  txn: Transaction,
) {
  const row = {
    user_id: userId,
    account_id: accountDbId,
    plaid_transaction_id: txn.transaction_id,
    pending_transaction_id: txn.pending_transaction_id ?? null,
    original_description: txn.original_description ?? null,
    amount: txn.amount,
    iso_currency_code: txn.iso_currency_code ?? null,
    date: txn.date,
    authorized_date: txn.authorized_date ?? null,
    // Plaid marks `name` (raw institution description) as a legacy field, but it
    // is still returned and is our best fallback when merchant_name is absent.
    // Read it through a non-deprecated shape to keep the value without the warning.
    name: (txn as { name?: string | null }).name ?? null,
    merchant_name: txn.merchant_name ?? null,
    pfc_primary: txn.personal_finance_category?.primary ?? null,
    pfc_detailed: txn.personal_finance_category?.detailed ?? null,
    payment_channel: txn.payment_channel ?? null,
    pending: txn.pending ?? false,
  };
  if (!isFeatureEnabled("transactionTimes")) return row;
  return {
    ...row,
    datetime: txn.datetime ?? null,
    authorized_datetime: txn.authorized_datetime ?? null,
  };
}

/**
 * Incrementally sync one item's transactions via /transactions/sync.
 *
 * Idempotency: transactions are upserted on the unique plaid_transaction_id, and
 * the cursor is only persisted after a full successful sync. If a run fails
 * mid-way, re-running from the previous cursor re-applies the same pages, and
 * the upserts produce no duplicates.
 */
export async function syncItemTransactions(
  item: PlaidItemRow,
  deadline = Number.POSITIVE_INFINITY,
): Promise<SyncResult> {
  const supabase = createServiceClient();

  // Serialize per item: only one run may own an item's sync at a time, so
  // overlapping triggers (webhook, cron, manual sync, auto-refresh, exchange)
  // can't double-spend Plaid API calls, duplicate notifications, or regress
  // the cursor. A stale claim from a crashed run is reclaimed automatically.
  const { data: claimed, error: claimError } = await supabase.rpc(
    "claim_item_sync",
    {
      p_item_id: item.id,
      p_stale_seconds: STALE_SYNC_SECONDS,
    },
  );
  if (claimError) {
    // Fail closed: without the claim, overlapping runs could double-spend
    // Plaid calls or pull a rotated token out from under each other.
    logError("sync.claim", claimError);
    return CLAIM_UNAVAILABLE_RESULT;
  }
  // Another run owns this item right now; it will persist the cursor.
  if (claimed !== true) return NOOP_RESULT;

  try {
    // Record the attempt on the item row before touching Plaid, so a crashed
    // run is visible even when no sync_jobs row completes. Best-effort: never
    // let observability break the sync itself.
    await recordCursorAttempt(supabase, {
      userId: item.user_id,
      itemDbId: item.id,
      nowIso: new Date().toISOString(),
    }).catch((error) => logError("sync.cursor-attempt", error));

    const outcome = await syncItemTransactionsInner(item, supabase, deadline);
    const cursorRecord = {
      userId: item.user_id,
      itemDbId: item.id,
      nowIso: new Date().toISOString(),
    };
    if (outcome.completed) {
      await recordCursorSuccess(supabase, cursorRecord).catch((error) =>
        logError("sync.cursor-success", error),
      );
    } else {
      await recordCursorPartialSuccess(supabase, {
        ...cursorRecord,
        startedWithoutCursor: !item.sync_cursor,
        priorSuccess: Boolean(item.last_sync_success_at),
      }).catch((error) => logError("sync.cursor-partial", error));
    }
    return outcome.result;
  } catch (error) {
    await recordCursorFailure(supabase, {
      userId: item.user_id,
      itemDbId: item.id,
      startedWithoutCursor: !item.sync_cursor,
      priorSuccess: Boolean(item.last_sync_success_at),
      nowIso: new Date().toISOString(),
    }).catch((failureError) => logError("sync.cursor-failure", failureError));
    throw error;
  } finally {
    try {
      const { error } = await supabase.rpc("release_item_sync", { p_item_id: item.id });
      if (error) logError("sync.release", error);
    } catch (error) {
      logError("sync.release", error);
    }
  }
}

type SyncedRow = ReturnType<typeof mapTransactionRow>;
type ServiceClient = ReturnType<typeof createServiceClient>;

/** The viewer's timezone for alert windows; a failed read falls back to UTC. */
async function loadAlertTimezone(supabase: ServiceClient, userId: string): Promise<string> {
  try {
    const { data, error } = await supabase.from("profiles").select("timezone").eq("id", userId).maybeSingle();
    if (error) throw error;
    return data?.timezone || "UTC";
  } catch (error) {
    logError("sync.alert-timezone", error);
    return "UTC";
  }
}

function largeTransactionCandidates(
  rows: SyncedRow[],
  threshold: number,
  today: string,
): NotificationCandidate[] {
  const oldest = addDays(today, -6);
  return rows
    .filter((row) => row.amount >= threshold && row.date >= oldest && row.date <= today)
    .map((row) => {
      const merchant = row.merchant_name || row.name || "Unknown";
      return {
        type: "large_transaction",
        subjectKey: row.pending_transaction_id ?? row.plaid_transaction_id,
        details: {
          title: `Large transaction: ${merchant}`,
          body: `A transaction of ${formatCurrency(row.amount)} was recorded at ${merchant} on ${row.date}.`,
        },
      };
    });
}

/**
 * An authorization preceding cancellation must not alert just because its
 * pending charge posts later. Date-only data cannot order same-day events.
 */
function isChargeAfterCancellation(row: SyncedRow, cancelledOn: string | undefined, today: string): boolean {
  if (!cancelledOn || row.pending || row.amount <= 0 || row.date > today) return false;
  return (row.authorized_date ?? row.date) > cancelledOn;
}

async function cancellationCandidates(
  supabase: ServiceClient,
  userId: string,
  rows: SyncedRow[],
  timezone: string,
  today: string,
): Promise<NotificationCandidate[]> {
  try {
    const { data: cancelledRows, error } = await supabase
      .from("cancelled_subscriptions").select("merchant, created_at").eq("user_id", userId);
    if (error) throw error;
    const cancelled = new Map<string, string>();
    for (const row of cancelledRows ?? []) {
      const date = dateKeyInTimezone(new Date(row.created_at), timezone);
      cancelled.set((row.merchant as string).trim().toLowerCase(), date);
    }
    const candidates: NotificationCandidate[] = [];
    for (const row of rows) {
      const merchant = (row.merchant_name || row.name || "").trim();
      if (!isChargeAfterCancellation(row, cancelled.get(merchant.toLowerCase()), today)) continue;
      candidates.push({
        type: "cancellation_watch", subjectKey: row.plaid_transaction_id,
        details: {
          title: `Charged after cancellation: ${merchant}`,
          body: `${merchant} charged ${formatCurrency(row.amount)} on ${row.date} after you marked it cancelled. Dispute or re-cancel.`,
        },
      });
    }
    return candidates;
  } catch (watchError) {
    logError("sync.cancellation_watch", watchError);
    return [];
  }
}

async function notifySyncedTransactions(
  supabase: ServiceClient,
  userId: string,
  rows: SyncedRow[],
): Promise<void> {
  const { data: alertPref, error: alertPrefError } = await supabase
    .from("alert_preferences").select("*").eq("user_id", userId).maybeSingle();
  if (alertPrefError) throw alertPrefError;
  const timezone = await loadAlertTimezone(supabase, userId);
  const today = dateKeyInTimezone(new Date(), timezone);
  const largeThreshold = Number(alertPref?.large_transaction_threshold ?? 500);
  const candidates = [
    ...largeTransactionCandidates(rows, largeThreshold, today),
    ...await cancellationCandidates(supabase, userId, rows, timezone, today),
  ];
  await createNotificationsBatch(userId, candidates, alertPref).catch((error) =>
    logError("sync.transaction_notifications", error),
  );
}

interface TransactionSyncPage {
  added: Transaction[];
  modified: Transaction[];
  removed: RemovedTransaction[];
  accounts: AccountBase[];
  next_cursor: string;
  has_more: boolean;
}

async function applyTransactionPage(
  item: PlaidItemRow,
  supabase: ReturnType<typeof createServiceClient>,
  data: TransactionSyncPage,
  notify: boolean,
  restart: boolean,
  getAccountMap: (accountIds: string[]) => Promise<Map<string, string>>,
): Promise<SyncResult> {
  await upsertAccounts(item.user_id, item.id, data.accounts);
  const changed = [...data.added, ...data.modified];
  const accountMap = await getAccountMap(changed.map((txn) => txn.account_id));
  const missingAccount = changed.find((txn) => !accountMap.has(txn.account_id));
  if (missingAccount) {
    throw new Error(
      `Unknown Plaid account ${missingAccount.account_id}; cursor was not advanced`,
    );
  }
  const upsertRows = changed.map((txn) =>
    mapTransactionRow(item.user_id, accountMap.get(txn.account_id)!, txn),
  );
  if (upsertRows.length > 0) {
    const { error } = await supabase
      .from("transactions")
      .upsert(upsertRows, { onConflict: "plaid_transaction_id" });
    if (error) throw error;
  }
  const removedIds = data.removed
    .map((row) => row.transaction_id)
    .filter((id): id is string => Boolean(id));
  // Queue removals until the full update chain has delivered replacements.
  // The RPC carries user edits and deletes the pending rows atomically.
  const { error: finishError } = await supabase.rpc("finish_transaction_sync_page", {
    p_user_id: item.user_id,
    p_item_id: item.id,
    p_removed_ids: removedIds,
    p_complete: !data.has_more,
    p_restart: restart,
  });
  if (finishError) throw finishError;
  // Automation and alerts run after the ledger write. Their failure cannot
  // invalidate a committed page or prevent the sync cursor from advancing.
  await processRuleAutomation(supabase, supabase, item.user_id, "sync", upsertRows.map(row => row.plaid_transaction_id))
    .catch((error) => logError("sync.rule_automation", error));
  if (notify && upsertRows.length > 0) {
    await notifySyncedTransactions(supabase, item.user_id, upsertRows)
      .catch((error) => logError("sync.transaction_notifications", error));
  }
  return {
    added: data.added.length,
    modified: data.modified.length,
    removed: data.removed.length,
  };
}

interface TransactionSyncLoopOptions {
  /** Repair uses a page bound. Routine runs use a time budget. */
  maxPages: number | null;
  deadline?: number;
  /** Emit large-transaction notifications for the rows applied. */
  notify: boolean;
}

interface TransactionSyncLoopOutcome {
  result: SyncResult;
  /** True only when `has_more` became false. */
  completed: boolean;
  pagesCompleted: number;
}

function shouldFetchTransactionPage(
  hasMore: boolean,
  pagesCompleted: number,
  maxPages: number | null,
): boolean {
  return hasMore && (maxPages === null || pagesCompleted < maxPages);
}

function nextTransactionCursor(
  cursor: string | undefined,
  page: TransactionSyncPage,
): string | undefined {
  if (!page.next_cursor && page.has_more) {
    throw new Error("Plaid returned an empty next cursor");
  }
  return page.next_cursor || cursor;
}

async function recoverTransactionSyncError(
  item: PlaidItemRow,
  error: unknown,
): Promise<void> {
  if (
    plaidErrorCode(error) === "TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION"
  ) {
    await clearItemRepairCursor(item.user_id, item.id);
  }
}

async function persistIncompleteRepairCursor(
  item: PlaidItemRow,
  cursor: string,
): Promise<void> {
  await updateItemRepairCursor(item.user_id, item.id, cursor);
}

async function persistCompletedTransactionSyncCursor(
  item: PlaidItemRow,
  cursor: string | undefined,
  committedCursor: string | undefined,
): Promise<void> {
  if (cursor && cursor !== committedCursor) {
    await completeItemCursor(item.user_id, item.id, cursor);
  } else if (item.repair_sync_started_at) {
    await clearItemRepairCursor(item.user_id, item.id);
  }
}

/**
 * Drive Plaid's `/transactions/sync` pagination for one item.
 *
 * Two rules from Plaid's pagination contract shape this loop:
 *
 * 1. Complete the chain when `has_more` is false. Repair has a page bound
 *    and routine sync has a time budget. Both resume from a separate cursor.
 * 2. The committed cursor must stay the one the update chain *began* with
 *    until `has_more` is false. Bounded Repair runs keep their intermediate
 *    position in a separate repair cursor, so a mutation error can discard it
 *    and restart from the committed cursor exactly as Plaid requires.
 *
 *    Within one run, the cursor also stays in memory until a clean exit. A
 *    thrown request or page write therefore retries that run's pages without
 *    skipping any updates.
 *
 * The row writes themselves stay per page: they are keyed by
 * plaid_transaction_id, so replaying a page after a failure is idempotent.
 */
async function runTransactionSyncLoop(
  item: PlaidItemRow,
  supabase: ReturnType<typeof createServiceClient>,
  options: TransactionSyncLoopOptions,
): Promise<TransactionSyncLoopOutcome> {
  const plaid = getPlaidClient();
  const accessToken = await decryptItemTokenAndUpgrade(item);

  const committedCursor = item.sync_cursor ?? undefined;
  const startCursor = item.repair_sync_cursor ?? committedCursor;
  let accountMap: Map<string, string> | undefined;
  async function getRunAccountMap(accountIds: string[]) {
    if (!accountMap || accountIds.some((id) => !accountMap!.has(id))) {
      accountMap = await getAccountIdMap(item.user_id);
    }
    return accountMap;
  }
  let cursor = startCursor;
  let hasMore = true;
  let pagesCompleted = 0;
  const result: SyncResult = { added: 0, modified: 0, removed: 0 };

  async function syncPages(): Promise<void> {
    if (!shouldFetchTransactionPage(hasMore, pagesCompleted, options.maxPages)) return;
    if (pagesCompleted > 0 && options.deadline !== undefined && Date.now() >= options.deadline) return;
    const response = await plaid.transactionsSync({
      access_token: accessToken,
      cursor,
      count: 500,
      options: { include_original_description: true },
    });
    const data = response.data as TransactionSyncPage;
    // Finish these writes before the next page can replace or remove the same rows.
    const pageResult = await applyTransactionPage(
      item, supabase, data, options.notify, pagesCompleted === 0 && startCursor === committedCursor, getRunAccountMap,
    );
    result.added += pageResult.added;
    result.modified += pageResult.modified;
    result.removed += pageResult.removed;
    cursor = nextTransactionCursor(cursor, data);
    hasMore = data.has_more;
    pagesCompleted += 1;
    return syncPages();
  }

  try {
    await syncPages();
  } catch (error) {
    await recoverTransactionSyncError(item, error);
    throw error;
  }

  if (hasMore) {
    // A bounded run may exit with more pages. At least one page ran,
    // and nextTransactionCursor rejected an empty resumable cursor.
    await persistIncompleteRepairCursor(item, cursor!);
  } else {
    await persistCompletedTransactionSyncCursor(item, cursor, committedCursor);
  }
  const warning = isPlaidReconnectWarning(item.error_code) ? item.error_code : null;
  await setItemStatus(item.user_id, item.id, "active", warning, item);
  return { result, completed: !hasMore, pagesCompleted };
}

async function syncItemTransactionsInner(
  item: PlaidItemRow,
  supabase: ReturnType<typeof createServiceClient>,
  deadline: number,
): Promise<{ result: SyncResult; completed: boolean }> {
  const { result, completed } = await runTransactionSyncLoop(item, supabase, {
    maxPages: null,
    notify: Boolean(item.sync_cursor),
    deadline: Math.min(deadline, Date.now() + ROUTINE_SYNC_BUDGET_MS),
  });
  return { result, completed };
}

/** Pull the Plaid error code out of an Axios-shaped error, if there is one. */
function plaidErrorCode(error: unknown): string | null {
  const details = error as { response?: { data?: { error_code?: unknown } }; error_code?: unknown } | null;
  const code = details?.response?.data?.error_code ?? details?.error_code;
  if (typeof code === "string" && /^[A-Z0-9_]{1,60}$/.test(code)) return code;
  return null;
}

export interface RepairBackfillOptions {
  /** Hard cap on pages fetched in a single repair run. */
  maxPages: number;
}

export interface RepairBackfillResult {
  pagesCompleted: number;
  maxPages: number;
  /** True only when has_more became false inside the bound. */
  completed: boolean;
  added: number;
  modified: number;
  removed: number;
}

export class ItemSyncInProgressError extends Error {
  constructor() {
    super("An item sync is already in progress");
    this.name = "ItemSyncInProgressError";
  }
}

/**
 * Bounded historical reconciliation for the authenticated repair action.
 *
 * Runs the same pagination loop as the routine sync, but capped at `maxPages`
 * so one repair cannot spin unboundedly against a long backlog. Progress is
 * durable in a separate repair cursor, while sync_cursor remains the chain's
 * recovery point until has_more is false. A mutation error clears only the
 * repair cursor, so the next run restarts the full chain from sync_cursor as
 * Plaid requires.
 *
 * Explicit Plaid tombstones (the `removed` array) are applied even when the
 * run is bounded — they are listed removals, not omissions. Transactions that
 * merely fail to appear in a partial response are never deleted.
 */
export async function backfillItemTransactions(
  item: PlaidItemRow,
  options?: RepairBackfillOptions,
): Promise<RepairBackfillResult> {
  const supabase = createServiceClient();
  const { data: claimed, error: claimError } = await supabase.rpc(
    "claim_item_sync",
    {
      p_item_id: item.id,
      p_stale_seconds: STALE_SYNC_SECONDS,
    },
  );
  if (claimError) throw claimError;
  if (claimed !== true) throw new ItemSyncInProgressError();
  try {
    return await backfillClaimedItemTransactions(item, options, supabase);
  } finally {
    const { error } = await supabase.rpc("release_item_sync", {
      p_item_id: item.id,
    });
    if (error) logError("repair.release", error);
  }
}

async function backfillClaimedItemTransactions(
  item: PlaidItemRow,
  options: RepairBackfillOptions | undefined,
  supabase: ReturnType<typeof createServiceClient>,
): Promise<RepairBackfillResult> {
  await recordCursorAttempt(supabase, {
    userId: item.user_id,
    itemDbId: item.id,
    nowIso: new Date().toISOString(),
  }).catch((error) => logError("repair.cursor-attempt", error));

  const maxPages = Math.max(1, Math.floor(options?.maxPages ?? REPAIR_MAX_PAGES));
  const { result, completed, pagesCompleted } = await runTransactionSyncLoop(
    item,
    supabase,
    { maxPages, notify: false },
  );

  const nowIso = new Date().toISOString();
  if (completed) {
    await recordCursorSuccess(supabase, {
      userId: item.user_id,
      itemDbId: item.id,
      nowIso,
    }).catch((error) => logError("repair.cursor-success", error));
  } else {
    await recordCursorPartialSuccess(supabase, {
      userId: item.user_id,
      itemDbId: item.id,
      startedWithoutCursor: !item.sync_cursor,
      priorSuccess: Boolean(item.last_sync_success_at),
      nowIso,
    }).catch((error) => logError("repair.cursor-partial", error));
  }

  return {
    pagesCompleted,
    maxPages,
    completed,
    added: result.added,
    modified: result.modified,
    removed: result.removed,
  };
}

/**
 * Best-effort run bookkeeping in sync_jobs (observability, must never break a
 * sync). Returns the job row id, or null if recording failed.
 */
async function recordJobStart(
  userId: string,
  itemDbId: string,
): Promise<string | null> {
  try {
    const supabase = createServiceClient();
    const { data, error } = await supabase
      .from("sync_jobs")
      .insert({
        user_id: userId,
        plaid_item_id: itemDbId,
        status: "running",
        attempts: 1,
      })
      .select("id")
      .single();
    if (error) throw error;
    return data.id as string;
  } catch (error) {
    logError("sync.job-record", error);
    return null;
  }
}

async function recordJobEnd(
  jobId: string | null,
  userId: string,
  status: "done" | "failed",
  lastError: string | null = null,
): Promise<void> {
  if (!jobId) return;
  try {
    const supabase = createServiceClient();
    // User-scoped (S-4): the job id is minted in this same run, but the
    // update must still be unable to touch another user's row.
    const { error } = await supabase
      .from("sync_jobs")
      .update({ status, last_error: lastError })
      .eq("id", jobId)
      .eq("user_id", userId);
    if (error) throw error;
  } catch (error) {
    logError("sync.job-record", error);
  }
}

async function notifyBrokenBank(
  userId: string,
  item: PlaidItemRow,
  code: string,
): Promise<void> {
  const timezone = await loadAlertTimezone(createServiceClient(), userId);
  const today = dateKeyInTimezone(new Date(), timezone);
  await createNotification(
    userId,
    "broken_bank",
    brokenBankDetails(item.institution_name, code),
    brokenBankSubjectKey(item.id, today),
    "exact",
  ).catch((err) => logError("sync.broken_bank_notification", err));
}

async function syncSingleItem(
  userId: string,
  item: PlaidItemRow,
  deadline: number,
  total: SyncResult,
): Promise<void> {
  const jobId = await recordJobStart(userId, item.id);
  try {
    const result = await syncItemTransactions(item, deadline);
    total.added += result.added;
    total.modified += result.modified;
    total.removed += result.removed;
    if (result === CLAIM_UNAVAILABLE_RESULT) {
      await recordJobEnd(jobId, userId, "failed", "SYNC_CLAIM_UNAVAILABLE");
    } else {
      await recordJobEnd(jobId, userId, "done");
    }
  } catch (error) {
    logError("sync.item", error);
    // Keep the real Plaid code (e.g. ITEM_LOGIN_REQUIRED) so Settings can
    // offer the right fix (reconnect) instead of a generic failure.
    const code = plaidErrorCode(error) ?? "sync_failed";
    const needsUserAction = requiresPlaidUserAction(code);
    const statusCode = !needsUserAction && isPlaidReconnectWarning(item.error_code) ? item.error_code : code;
    await setItemStatus(item.user_id, item.id, needsUserAction ? "error" : "active", statusCode, item)
      .catch((statusError) => logError("sync.item-status", statusError));
    await recordJobEnd(jobId, userId, "failed", code);
    if (needsUserAction) {
      await notifyBrokenBank(userId, item, code);
    }
  }
}

/** Sync every active item for a user. Per-item failures are isolated. */
export async function syncAllForUser(userId: string, deadline = Number.POSITIVE_INFINITY): Promise<SyncResult> {
  const items = await listActiveItems(userId, { retryTransient: true });
  const total: SyncResult = { added: 0, modified: 0, removed: 0 };

  const syncNext = async (index: number): Promise<void> => {
    if (index >= items.length || Date.now() >= deadline) return;
    await syncSingleItem(userId, items[index]!, deadline, total);
    return syncNext(index + 1);
  };
  await syncNext(0);

  // Fresh transactions/balances just landed — drop this user's cached dashboard
  // so the next render recomputes instead of serving pre-sync numbers.
  invalidateDashboardCache(userId);
  return total;
}
