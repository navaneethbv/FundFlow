import { accountDisplayLabel } from "@/lib/account-label";
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  HoldingJoinRow,
  HoldingSnapshotRow,
  InvestmentAccountSummary,
  InvestmentTransactionRow,
} from "@/lib/investments";
import { dedupeRelinkedAccounts } from "@/lib/relinked-accounts";
import { fetchAllRows } from "@/lib/paged-query";

interface HoldingQueryRow {
  id: string;
  account_id: string | null;
  manual_account_id: string | null;
  quantity: number | null;
  institution_price: number | null;
  institution_value: number | null;
  source: "plaid" | "manual";
  is_active: boolean;
  securities: {
    name: string;
    ticker: string | null;
    security_type: string | null;
    close_price: number | null;
  } | null;
}

/** Loads every holding visible to the caller (owner or shared household account), joined for display. */
export async function loadHoldings(
  supabase: SupabaseClient,
): Promise<HoldingJoinRow[]> {
  const { data, error } = await supabase
    .from("holdings")
    .select(
      "id, account_id, manual_account_id, quantity, institution_price, institution_value, source, is_active, securities(name, ticker, security_type, close_price)",
    );
  if (error) throw error;

  const rows = (data ?? []) as unknown as HoldingQueryRow[];
  // Deduplicated: a few accounts can hold hundreds of positions, and the list
  // is written into the request URL.
  const accountIds = [...new Set(rows.flatMap((r) => r.account_id ?? []))];
  const manualAccountIds = [...new Set(rows.flatMap((r) => r.manual_account_id ?? []))];

  const [accountsResult, manualResult] = await Promise.all([
    accountIds.length > 0
      ? supabase.from("accounts").select("id, name").in("id", accountIds)
      : Promise.resolve({ data: [], error: null }),
    manualAccountIds.length > 0
      ? supabase.from("manual_accounts").select("id, name").in("id", manualAccountIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (accountsResult.error) throw accountsResult.error;
  if (manualResult.error) throw manualResult.error;

  const accountNames = new Map<string, string>(
    (accountsResult.data ?? []).map((a: { id: string; name: string | null }) => [
      a.id,
      a.name ?? "Account",
    ]),
  );
  const manualNames = new Map<string, string>(
    (manualResult.data ?? []).map((a: { id: string; name: string }) => [a.id, a.name]),
  );

  return rows.map((row) => {
    const accountName = row.account_id
      ? accountNames.get(row.account_id) ?? "Account"
      : manualNames.get(row.manual_account_id ?? "") ?? "Manual account";
    return {
      id: row.id,
      accountId: row.account_id,
      manualAccountId: row.manual_account_id,
      accountName,
      securityName: row.securities?.name ?? "Unnamed security",
      ticker: row.securities?.ticker ?? null,
      securityType: row.securities?.security_type ?? null,
      quantity: row.quantity,
      price: row.institution_price ?? row.securities?.close_price ?? null,
      value: row.institution_value,
      source: row.source,
      isActive: row.is_active,
    };
  });
}

/**
 * Loads snapshot history for the caller's own holdings (used for balance
 * history and movers).
 *
 * `since` bounds the read to a date window. The Investments page's performance
 * chart genuinely needs the whole history and omits it; the dashboard widget
 * needs only the newest two dates and must pass one, because the dashboard
 * re-renders every two minutes and CLAUDE.md's frugality invariant forbids
 * reintroducing a select-all on that path.
 */
export async function loadHoldingSnapshots(
  supabase: SupabaseClient,
  options?: Readonly<{ since?: string }>,
): Promise<HoldingSnapshotRow[]> {
  const data = await fetchAllRows<Record<string, unknown>>((from, to) => {
    let query = supabase
      .from("holding_snapshots")
      .select("holding_id, snapshot_date, quantity, price, value")
      .order("snapshot_date", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to);
    if (options?.since) query = query.gte("snapshot_date", options.since);
    return query;
  });
  return data.map((row) => ({
    holdingId: row.holding_id as string,
    snapshotDate: row.snapshot_date as string,
    quantity: row.quantity as number | null,
    price: row.price as number | null,
    value: row.value as number | null,
  }));
}

interface InvestmentTransactionQueryRow {
  account_id: string | null;
  security_id: string | null;
  date: string;
  amount: number | string;
  txn_type: string | null;
  txn_subtype: string | null;
  iso_currency_code: string | null;
  securities: { name: string; ticker: string | null } | null;
}

/** Active investment transactions for performance flows and income (Phase 9B). */
export async function loadInvestmentTransactions(
  supabase: SupabaseClient,
): Promise<InvestmentTransactionRow[]> {
  const data = await fetchAllRows<InvestmentTransactionQueryRow>((from, to) =>
    supabase
      .from("investment_transactions")
      .select("account_id, security_id, date, amount, txn_type, txn_subtype, iso_currency_code, securities(name, ticker)")
      .eq("is_active", true)
      .order("date", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to),
  );
  return data.map((row) => ({
    accountId: row.account_id ?? null,
    date: row.date,
    amount: Number(row.amount),
    txnType: row.txn_type ?? null,
    txnSubtype: row.txn_subtype,
    currency: row.iso_currency_code ?? null,
    securityId: row.security_id ?? null,
    securityName: row.securities?.name ?? null,
    ticker: row.securities?.ticker ?? null,
  }));
}

export interface AccountOption {
  id: string;
  name: string;
  source: "plaid" | "manual";
}

/** Every account (Plaid or manual) the caller could attach a manual holding to. */
export async function loadHoldingAccountOptions(
  supabase: SupabaseClient,
  userId: string,
): Promise<AccountOption[]> {
  const [accountsResult, manualResult] = await Promise.all([
    supabase.from("accounts").select("id, name").eq("user_id", userId),
    supabase.from("manual_accounts").select("id, name").eq("user_id", userId),
  ]);
  if (accountsResult.error) throw accountsResult.error;
  if (manualResult.error) throw manualResult.error;

  return [
    ...(accountsResult.data ?? []).map((a: { id: string; name: string | null }) => ({
      id: a.id,
      name: a.name ?? "Account",
      source: "plaid" as const,
    })),
    ...(manualResult.data ?? []).map((a: { id: string; name: string }) => ({
      id: a.id,
      name: a.name,
      source: "manual" as const,
    })),
  ];
}

/** Loads connected investment/brokerage accounts for coverage accounting. */
export async function loadInvestmentAccounts(
  supabase: SupabaseClient,
  userId: string,
): Promise<InvestmentAccountSummary[]> {
  const [plaidResult, manualResult] = await Promise.all([
    supabase
      .from("accounts")
      .select("id, plaid_item_id, name, mask, type, subtype, current_balance, iso_currency_code, updated_at, plaid_items(institution_name)")
      .eq("user_id", userId),
    supabase
      .from("manual_accounts")
      .select("id, name, account_type, balance")
      .eq("user_id", userId),
  ]);
  if (plaidResult.error) throw plaidResult.error;
  if (manualResult.error) throw manualResult.error;

  const isInvestment = (type: string | null, subtype: string | null) => {
    const t = type?.toLowerCase() ?? "";
    const s = subtype?.toLowerCase() ?? "";
    return (
      t === "investment" ||
      t === "brokerage" ||
      s.includes("401k") ||
      s.includes("401(k)") ||
      s.includes("ira") ||
      s.includes("roth") ||
      s.includes("brokerage") ||
      s.includes("retirement") ||
      s.includes("pension") ||
      s.includes("mutual fund")
    );
  };

  const plaidAccounts = dedupeRelinkedAccounts(plaidResult.data ?? [])
    .filter((a) => isInvestment(a.type as string | null, a.subtype as string | null))
    .map((a) => ({
      id: a.id as string,
      name: accountDisplayLabel(a.name as string | null, a.mask as string | null),
      updatedAt: (a.updated_at as string | null) ?? null,
      institutionName: (Array.isArray(a.plaid_items) ? a.plaid_items[0]?.institution_name : (a.plaid_items as { institution_name?: string | null } | null)?.institution_name) ?? null,
      source: "plaid" as const,
      type: (a.type as string | null) ?? null,
      subtype: (a.subtype as string | null) ?? null,
      balance: a.current_balance !== null ? Number(a.current_balance) : null,
      currency: (a.iso_currency_code as string | null) ?? "USD",
      currencyKnown: a.iso_currency_code != null,
    }));

  const manualAccounts = (manualResult.data ?? [])
    .filter((a) => isInvestment(a.account_type as string | null, null))
    .map((a) => ({
      id: a.id as string,
      name: a.name as string,
      source: "manual" as const,
      type: (a.account_type as string | null) ?? null,
      subtype: null,
      balance: a.balance !== null ? Number(a.balance) : null,
      currency: "USD",
    }));

  return [...plaidAccounts, ...manualAccounts].sort((a, b) =>
    a.name.localeCompare(b.name),
  );
}

export interface InvestmentItemStatus {
  plaidItemId: string;
  institutionName: string;
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  /** Last recorded investments outcome (synced / product_not_ready / ...). */
  outcome: string | null;
  stale: boolean;
}

const INVESTMENT_STALE_AFTER_MS = 48 * 60 * 60 * 1000;
const INVESTMENT_JOB_PAGE_SIZE = 1_000;

interface InvestmentSyncJobRow {
  id: string;
  plaid_item_id: string;
  updated_at: string;
  status: string;
  last_error: string | null;
}

interface InvestmentItemRow {
  id: string;
  institution_name: string | null;
}

async function loadInvestmentItems(
  supabase: SupabaseClient,
  userId: string,
): Promise<InvestmentItemRow[]> {
  const rows: InvestmentItemRow[] = [];
  for (let page = 0; ; page += 1) {
    const from = page * INVESTMENT_JOB_PAGE_SIZE;
    const { data, error } = await supabase
      .from("plaid_items")
      .select("id, institution_name")
      .eq("user_id", userId)
      .order("created_at")
      .order("id")
      .range(from, from + INVESTMENT_JOB_PAGE_SIZE - 1);
    if (error) throw error;
    const batch = (data ?? []) as InvestmentItemRow[];
    rows.push(...batch);
    if (batch.length < INVESTMENT_JOB_PAGE_SIZE) return rows;
  }
}

async function loadInvestmentSyncJobs(
  supabase: SupabaseClient,
  userId: string,
): Promise<InvestmentSyncJobRow[]> {
  const rows: InvestmentSyncJobRow[] = [];
  for (let page = 0; ; page += 1) {
    const from = page * INVESTMENT_JOB_PAGE_SIZE;
    const { data, error } = await supabase
      .from("sync_jobs")
      .select("id, plaid_item_id, updated_at, status, last_error")
      .eq("user_id", userId)
      .eq("job_type", "investments")
      .order("updated_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, from + INVESTMENT_JOB_PAGE_SIZE - 1);
    if (error) throw error;
    const batch = (data ?? []) as InvestmentSyncJobRow[];
    rows.push(...batch);
    if (batch.length < INVESTMENT_JOB_PAGE_SIZE) return rows;
  }
}

/**
 * Per-item investment sync status for the Investments page. Loads the most
 * recent investment sync_jobs row per Plaid item, scoped to the caller, so the
 * page can explain a missing portfolio without inventing holdings.
 */
export async function loadInvestmentSyncStatus(
  supabase: SupabaseClient,
  userId: string,
): Promise<InvestmentItemStatus[]> {
  const [items, jobs] = await Promise.all([
    loadInvestmentItems(supabase, userId),
    loadInvestmentSyncJobs(supabase, userId),
  ]);

  const latestAttemptByItem = new Map<string, InvestmentSyncJobRow>();
  const latestSuccessByItem = new Map<string, InvestmentSyncJobRow>();
  for (const job of jobs) {
    if (!latestAttemptByItem.has(job.plaid_item_id)) {
      latestAttemptByItem.set(job.plaid_item_id, job);
    }
    if (
      job.status === "done" &&
      !job.last_error &&
      !latestSuccessByItem.has(job.plaid_item_id)
    ) {
      latestSuccessByItem.set(job.plaid_item_id, job);
    }
  }
  const now = Date.now();
  return items.map((item) => {
    const itemId = item.id;
    const latestAttempt = latestAttemptByItem.get(itemId);
    const lastSuccessAt = latestSuccessByItem.get(itemId)?.updated_at ?? null;
    const successTimestamp = lastSuccessAt ? Date.parse(lastSuccessAt) : Number.NaN;
    return {
      plaidItemId: itemId,
      institutionName: item.institution_name ?? "Bank",
      lastAttemptAt: latestAttempt?.updated_at ?? null,
      lastSuccessAt,
      outcome: latestAttempt?.last_error ?? null,
      stale: Number.isFinite(successTimestamp) && now - successTimestamp > INVESTMENT_STALE_AFTER_MS,
    };
  });
}
