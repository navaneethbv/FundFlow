import { annotationProjectionColumns, storedRuleActions, type RuleActions } from "@/lib/rule-actions";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fromTransactionRow, type RawFinanceTransaction, type TransactionRow } from "@/lib/finance-domain";
import { scopeQueryUserId, type FinancialScope } from "@/lib/financial-scope";
import { IN_FILTER_CHUNK_SIZE } from "@/lib/postgrest-limits";
import { chunkArray, runSequentially } from "@/lib/async";

/**
 * Bounded, column-explicit reads for the canonical projection.
 *
 * Two rules exist here so no page can regress them: never `select("*")` on a
 * table that grows forever, and never issue an unbounded read — the dashboard
 * re-renders every two minutes, so an all-time select multiplies with time.
 */

export const FINANCE_TRANSACTION_COLUMNS =
  "id, user_id, account_id, manual_account_id, plaid_transaction_id, date, amount, merchant_name, name, pfc_primary, pfc_detailed, pending";

/** Supabase caps a single range request; page well under it. */
export const FINANCE_PAGE_SIZE = 1000;

/** Hard ceiling for one request. Callers needing more must page deliberately. */
export const FINANCE_MAX_ROWS = 25_000;

export interface FinanceWindow {
  /** Inclusive `YYYY-MM-DD`. */
  start: string;
  /** Exclusive `YYYY-MM-DD`. */
  endExclusive: string;
}

/** "2026-07" + delta months, pure string math (no timezone surprises). */
function addMonths(ym: string, delta: number): string {
  const [y, m] = ym.split("-").map(Number);
  const total = y! * 12 + (m! - 1) + delta;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return `${ny}-${String(nm).padStart(2, "0")}`;
}

/** The window covering `anchorMonth` and the `monthsBack` months before it. */
export function monthWindow(anchorMonth: string, monthsBack: number): FinanceWindow {
  return {
    start: `${addMonths(anchorMonth, -monthsBack)}-01`,
    endExclusive: `${addMonths(anchorMonth, 1)}-01`,
  };
}

export interface FetchFinanceOptions {
  scope: FinancialScope;
  window?: FinanceWindow;
  /** Filter transactions to a specific account. */
  accountId?: string;
  /** Default false: pending rows count in every total (see finance-domain). */
  excludePending?: boolean;
  pageSize?: number;
  maxRows?: number;
}

export interface FinanceFetchResult {
  rows: RawFinanceTransaction[];
  /** True when `maxRows` cut the read short, so callers can say so honestly. */
  truncated: boolean;
}

type MerchantRuleRow = {
  match_type: "merchant" | "keyword" | "account";
  pattern: string;
  display_name: string | null;
  category: string | null;
  enabled: boolean;
};

async function fetchFinancePage(
  supabase: SupabaseClient,
  userId: string | undefined,
  options: FetchFinanceOptions,
  offset: number,
  pageSize: number,
): Promise<TransactionRow[]> {
  let query = supabase.from("transactions").select(FINANCE_TRANSACTION_COLUMNS);
  if (userId) query = query.eq("user_id", userId);
  if (options.accountId) query = query.eq("account_id", options.accountId);
  if (options.excludePending) query = query.eq("pending", false);
  if (options.window) {
    query = query
      .gte("date", options.window.start)
      .lt("date", options.window.endExclusive);
  }
  const { data, error } = await query
    .order("date", { ascending: true })
    .order("id", { ascending: true })
    .range(offset, offset + pageSize - 1);
  if (error) throw error;
  return (data ?? []) as unknown as TransactionRow[];
}

/** Row count for the same filters, so pages can be fetched in parallel. */
async function fetchFinancePageCount(
  supabase: SupabaseClient,
  userId: string | undefined,
  options: FetchFinanceOptions,
): Promise<number> {
  let query = supabase
    .from("transactions")
    .select("id", { count: "exact", head: true });
  if (userId) query = query.eq("user_id", userId);
  if (options.accountId) query = query.eq("account_id", options.accountId);
  if (options.excludePending) query = query.eq("pending", false);
  if (options.window) {
    query = query
      .gte("date", options.window.start)
      .lt("date", options.window.endExclusive);
  }
  const { count, error } = await query;
  if (error) throw error;
  return count ?? 0;
}

/** Independent page windows may be fetched concurrently; cap the fan-out so a
 *  huge range does not fire dozens of simultaneous requests. */
const PAGE_CONCURRENCY = 6;

export async function fetchFinanceTransactions(
  supabase: SupabaseClient,
  options: FetchFinanceOptions,
): Promise<FinanceFetchResult> {
  const pageSize = options.pageSize ?? FINANCE_PAGE_SIZE;
  const maxRows = options.maxRows ?? FINANCE_MAX_ROWS;
  const userId = scopeQueryUserId(options.scope);
  const maxPages = Math.ceil(maxRows / pageSize);

  // The count is fetched in parallel with page zero, then every remaining page
  // is read concurrently in bounded batches. The old serial walk cost ~30
  // round-trips on a 30k-row range; this brings it down to a couple of batches
  // while keeping the exact same deterministic date+id windows.
  const [count, firstPage] = await Promise.all([
    fetchFinancePageCount(supabase, userId, options),
    fetchFinancePage(supabase, userId, options, 0, pageSize),
  ]);

  const rows: RawFinanceTransaction[] = [];
  for (const row of firstPage) rows.push(fromTransactionRow(row));

  const totalPages = Math.min(maxPages, Math.max(1, Math.ceil(count / pageSize)));
  const remainingPages = Array.from({ length: Math.max(0, totalPages - 1) }, (_, index) => index + 1);
  await runSequentially(chunkArray(remainingPages, PAGE_CONCURRENCY), async (pageBatch) => {
    const pages = await Promise.all(
      pageBatch.map((pageIndex) => fetchFinancePage(supabase, userId, options, pageIndex * pageSize, pageSize)),
    );
    for (const page of pages) {
      for (const row of page) rows.push(fromTransactionRow(row));
    }
  });

  if (rows.length >= maxRows) return { rows: rows.slice(0, maxRows), truncated: true };
  return { rows, truncated: false };
}

export interface CanonicalProjectionResult {
  transactions: import("@/lib/finance-domain").CanonicalFinanceTransaction[];
  currencyByAccountId: Map<string, string>;
  /** Reuse the already owner-scoped names for report selectors. */
  accountNames?: Map<string, string>;
  truncated: boolean;
}

function assertProjectionQuery(
  table: string,
  result: { error: { code?: string } | null },
): void {
  if (!result.error) return;
  const suffix = result.error.code ? `:${result.error.code}` : "";
  throw new Error(`finance_projection_query_failed:${table}${suffix}`);
}

interface SplitRow {
  transaction_id: string;
  category: string;
  amount: number | string;
}

type ProjectionPage<T> = { data: T[] | null; error: { code?: string } | null };

/** Reads a projection dependency to exhaustion with stable range windows. */
async function loadProjectionRows<T>(
  table: string,
  fetchPage: (from: number, to: number) => PromiseLike<ProjectionPage<T>>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += FINANCE_PAGE_SIZE) {
    const result = await fetchPage(from, from + FINANCE_PAGE_SIZE - 1);
    assertProjectionQuery(table, result);
    const page = result.data ?? [];
    rows.push(...page);
    if (page.length < FINANCE_PAGE_SIZE) return rows;
  }
}

/** `:CODE` suffix for the thrown error message, or "" when there is none. */
function errorCodeSuffix(error: unknown): string {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
  ) {
    return `:${error.code}`;
  }
  return "";
}

/**
 * Runs a set of independent reads with a concurrency cap, so a wide range can
 * fan out without firing dozens of simultaneous Supabase requests (which
 * trips connection/rate limits and surfaces as a generic query error).
 */
export async function runBatched<T>(
  tasks: ReadonlyArray<() => PromiseLike<T>>,
  concurrency: number,
): Promise<T[]> {
  const results: T[] = new Array(tasks.length);
  let next = 0;
  async function runWorker(): Promise<void> {
    const index = next;
    next += 1;
    if (index >= tasks.length) return;
    results[index] = await tasks[index]();
    return runWorker();
  }
  const workers = Array.from({ length: Math.min(concurrency, tasks.length) }, () => runWorker());
  await Promise.all(workers);
  return results;
}

/** Cap for split-chunk reads and other dependency fan-out. */
export const DEPENDENCY_CONCURRENCY = 6;

/**
 * `transaction_splits` reads chunked transaction ids: PostgREST builds an
 * `in.(...)` list into the URL, and the whole page's ids at once overruns the
 * request line. See `IN_FILTER_CHUNK_SIZE` for the budget.
 */
const SPLIT_CHUNK_SIZE = IN_FILTER_CHUNK_SIZE;

function buildSplitChunkQueries(
  supabase: SupabaseClient,
  txnIds: readonly string[],
  userId: string | null | undefined,
): Array<() => Promise<SplitRow[]>> {
  const queries: Array<() => Promise<SplitRow[]>> = [];
  for (let i = 0; i < txnIds.length; i += SPLIT_CHUNK_SIZE) {
    const chunk = txnIds.slice(i, i + SPLIT_CHUNK_SIZE);
    queries.push(() =>
      loadProjectionRows<SplitRow>("transaction_splits", (from, to) => {
        let splitsQuery = supabase
          .from("transaction_splits")
          .select("transaction_id,category,amount")
          .in("transaction_id", chunk)
          .order("id")
          .range(from, to);
        if (userId) splitsQuery = splitsQuery.eq("user_id", userId);
        return splitsQuery as unknown as PromiseLike<ProjectionPage<SplitRow>>;
      }),
    );
  }
  return queries;
}

/** Flattens the per-chunk split rows into the projection's split input. */
function collectSplits(
  chunks: readonly SplitRow[][],
): Array<{ transactionId: string; category: string; amount: number }> {
  const splits: Array<{ transactionId: string; category: string; amount: number }> = [];
  for (const chunk of chunks) {
    for (const s of chunk) {
      splits.push({
        transactionId: s.transaction_id,
        category: s.category,
        amount: Number(s.amount),
      });
    }
  }
  return splits;
}

interface OverrideRow {
  transaction_id: string;
  display_category: string | null;
  cash_flow_classification: CashFlowClassification;
}

type CashFlowClassification = "expense" | "income" | null;

function buildOverrideChunkQueries(
  supabase: SupabaseClient,
  txnIds: readonly string[],
  userId: string | null | undefined,
): Array<() => Promise<OverrideRow[]>> {
  const queries: Array<() => Promise<OverrideRow[]>> = [];
  for (let i = 0; i < txnIds.length; i += SPLIT_CHUNK_SIZE) {
    const chunk = txnIds.slice(i, i + SPLIT_CHUNK_SIZE);
    queries.push(() =>
      loadProjectionRows<OverrideRow>("transaction_annotations", (from, to) => {
        let overrideQuery = supabase
          .from("transaction_annotations")
          .select(annotationProjectionColumns("transaction_id, display_category, cash_flow_classification"))
          .in("transaction_id", chunk)
          .order("id")
          .range(from, to);
        if (userId) overrideQuery = overrideQuery.eq("user_id", userId);
        return overrideQuery as unknown as PromiseLike<ProjectionPage<OverrideRow>>;
      }),
    );
  }
  return queries;
}

/** Flattens the per-chunk override rows into the projection's input. */
function collectOverrides(
  chunks: readonly OverrideRow[][],
): Array<{
  transactionId: string;
  displayCategory: string | null;
  cashFlowClassification: CashFlowClassification;
  ruleActions?: RuleActions;
}> {
  const overrides: Array<{
    transactionId: string;
    displayCategory: string | null;
    cashFlowClassification: CashFlowClassification;
  ruleActions?: RuleActions;
  }> = [];
  for (const chunk of chunks) {
    for (const row of chunk) {
      const classification = row.cash_flow_classification;
      overrides.push({
        transactionId: row.transaction_id,
        displayCategory: row.display_category,
        ruleActions: storedRuleActions(row),
        cashFlowClassification:
          classification === "expense" || classification === "income"
            ? classification
            : null,
      });
    }
  }
  return overrides;
}

/** Account currency and (where set) display name, keyed by account id. */
function buildAccountMaps(
  accounts: ReadonlyArray<{ id: string; name?: string | null; iso_currency_code?: string | null }>,
): { currencyByAccountId: Map<string, string>; accountNames: Map<string, string> } {
  const currencyByAccountId = new Map<string, string>();
  const accountNames = new Map<string, string>();
  for (const acc of accounts) {
    currencyByAccountId.set(acc.id, String(acc.iso_currency_code ?? "").trim().toUpperCase());
    if (acc.name) accountNames.set(acc.id, acc.name);
  }
  return { currencyByAccountId, accountNames };
}

export async function loadCanonicalProjection(
  supabase: SupabaseClient,
  options: FetchFinanceOptions,
): Promise<CanonicalProjectionResult> {
  const userId = scopeQueryUserId(options.scope);
  let fetchResult: FinanceFetchResult;
  try {
    fetchResult = await fetchFinanceTransactions(supabase, options);
  } catch (error) {
    throw new Error(`finance_projection_query_failed:transactions${errorCodeSuffix(error)}`);
  }
  const txnIds = fetchResult.rows.map((r) => r.id);

  const accountsPromise = loadProjectionRows<{
    id: string;
    name: string | null;
    iso_currency_code: string | null;
  }>("accounts", (from, to) => {
    let query = supabase
      .from("accounts")
      .select("id,name,iso_currency_code")
      .order("id")
      .range(from, to);
    if (userId) query = query.eq("user_id", userId);
    return query as unknown as PromiseLike<ProjectionPage<{
      id: string;
      name: string | null;
      iso_currency_code: string | null;
    }>>;
  });
  const rulesPromise = loadProjectionRows<MerchantRuleRow>("merchant_rules", (from, to) => {
    let query = supabase
      .from("merchant_rules")
      .select("match_type,pattern,display_name,category,enabled")
      .order("created_at")
      .order("id")
      .range(from, to);
    if (userId) query = query.eq("user_id", userId);
    return query as unknown as PromiseLike<ProjectionPage<MerchantRuleRow>>;
  });
  const overridesPromise = loadProjectionRows<{
    source_category: string;
    display_category: string;
  }>("category_overrides", (from, to) => {
    let query = supabase
      .from("category_overrides")
      .select("source_category,display_category")
      .order("id")
      .range(from, to);
    if (userId) query = query.eq("user_id", userId);
    return query as unknown as PromiseLike<ProjectionPage<{
      source_category: string;
      display_category: string;
    }>>;
  });
  const refundsPromise = loadProjectionRows<{
    charge_transaction_id: string;
    refund_transaction_id: string;
  }>("linked_refunds", (from, to) => {
    let query = supabase
      .from("linked_refunds")
      .select("charge_transaction_id,refund_transaction_id")
      .order("id")
      .range(from, to);
    if (userId) query = query.eq("user_id", userId);
    return query as unknown as PromiseLike<ProjectionPage<{
      charge_transaction_id: string;
      refund_transaction_id: string;
    }>>;
  });
  const transfersPromise = loadProjectionRows<{
    out_transaction_id: string;
    in_transaction_id: string;
  }>("linked_transfers", (from, to) => {
    let query = supabase
      .from("linked_transfers")
      .select("out_transaction_id,in_transaction_id")
      .order("id")
      .range(from, to);
    if (userId) query = query.eq("user_id", userId);
    return query as unknown as PromiseLike<ProjectionPage<{
      out_transaction_id: string;
      in_transaction_id: string;
    }>>;
  }).catch((error: unknown) => {
    // Unmigrated deployment: the table's migration hasn't been applied yet.
    // Degrade to "no linked transfers" (the pre-feature behavior) instead of
    // failing every projection consumer, mirroring the transactionsParity
    // feature-flag approach.
    if (error instanceof Error && error.message.includes("linked_transfers:42P01")) {
      return [] as Array<{ out_transaction_id: string; in_transaction_id: string }>;
    }
    throw error;
  });
  const duplicatesPromise = loadProjectionRows<{ excluded_transaction_id: string }>(
    "linked_duplicates",
    (from, to) => {
      let query = supabase
        .from("linked_duplicates")
        .select("excluded_transaction_id")
        .order("id")
        .range(from, to);
      if (userId) query = query.eq("user_id", userId);
      return query as unknown as PromiseLike<ProjectionPage<{
        excluded_transaction_id: string;
      }>>;
    },
  );

  const splitChunksPromises = buildSplitChunkQueries(supabase, txnIds, userId);
  const overrideChunksPromises = buildOverrideChunkQueries(supabase, txnIds, userId);

  // The split/override chunk batches are elements of the Promise.all, not an
  // awaited spread: awaiting them here would finish every chunk read before
  // the five dependency queries even start.
  const [accounts, rules, overrides, refunds, transfers, duplicates, splitResChunks, overrideResChunks] =
    await Promise.all([
      accountsPromise,
      rulesPromise,
      overridesPromise,
      refundsPromise,
      transfersPromise,
      duplicatesPromise,
      runBatched(splitChunksPromises, DEPENDENCY_CONCURRENCY),
      runBatched(overrideChunksPromises, DEPENDENCY_CONCURRENCY),
    ]);

  const { currencyByAccountId, accountNames } = buildAccountMaps(accounts);

  const merchantRules = (rules as MerchantRuleRow[]).map((r) => ({
    matchType: r.match_type,
    pattern: r.pattern,
    displayName: r.display_name,
    category: r.category,
    enabled: r.enabled,
  }));

  const categoryOverrides = (overrides as Array<{
    source_category: string;
    display_category: string;
  }>).map((c) => ({
    sourceCategory: c.source_category,
    displayCategory: c.display_category,
  }));

  const linkedRefunds = (refunds as Array<{
    charge_transaction_id: string;
    refund_transaction_id: string;
  }>).map((rf) => ({
    chargeTransactionId: rf.charge_transaction_id,
    refundTransactionId: rf.refund_transaction_id,
  }));

  const linkedTransfers = (transfers as Array<{
    out_transaction_id: string;
    in_transaction_id: string;
  }>).map((tf) => ({
    outTransactionId: tf.out_transaction_id,
    inTransactionId: tf.in_transaction_id,
  }));

  const splits = collectSplits(splitResChunks);
  const transactionOverrides = collectOverrides(overrideResChunks);

  const { projectFinanceTransactions } = await import("@/lib/finance-domain");

  return {
    transactions: projectFinanceTransactions({
      rows: fetchResult.rows,
      accountNames,
      merchantRules,
      categoryOverrides,
      splits,
      linkedRefunds,
      linkedTransfers,
      transactionOverrides,
      excludedTransactionIds: new Set(
        (duplicates as Array<{ excluded_transaction_id: string }>)
          .map((row) => row.excluded_transaction_id),
      ),
    }),
    currencyByAccountId,
    accountNames,
    truncated: fetchResult.truncated,
  };
}
