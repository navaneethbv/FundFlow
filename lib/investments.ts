/**
 * Phase 9A: pure aggregation over already-fetched holdings and snapshots.
 * No Supabase or Plaid imports here — see lib/investment-sync.ts for the I/O
 * side. Keeping this pure is what makes buildInvestmentsPage exhaustively
 * unit-testable without a database.
 */

import { addDays } from "@/lib/date-utils";

export interface HoldingJoinRow {
  id: string; // holdings.id
  accountId: string | null;
  manualAccountId: string | null;
  accountName: string;
  securityName: string;
  ticker: string | null;
  securityType: string | null; // null => grouped under "Unclassified"
  quantity: number | null;
  price: number | null; // institution_price ?? securities.close_price
  value: number | null; // institution_value
  source: "plaid" | "manual";
  isActive: boolean;
}

export interface HoldingSnapshotRow {
  holdingId: string;
  snapshotDate: string; // YYYY-MM-DD
  quantity: number | null;
  price: number | null;
  value: number | null;
}

export interface HoldingRow extends HoldingJoinRow {
  weightPct: number; // value / portfolio total, 0 when total is 0
  periodChangePct: number | null; // price change over the available history, null without it
}

export interface InvestmentAccountSummary {
  currencyKnown?: boolean;
  institutionName?: string | null;
  updatedAt?: string | null;
  id: string;
  name: string;
  source: "plaid" | "manual";
  type: string | null;
  subtype: string | null;
  balance: number | null;
  currency: string;
}

export interface InvestmentAccountCoverageItem extends InvestmentAccountSummary {
  holdingValue: number | null;
  displayValue: number;
  valueSource: "holdings" | "account-balance";
}

export interface InvestmentAccountCoverage {
  accounts: InvestmentAccountCoverageItem[];
  total: number;
  accountsWithoutHoldings: number;
}

export function buildInvestmentAccountCoverage(
  accounts: InvestmentAccountSummary[],
  holdings: HoldingJoinRow[],
): InvestmentAccountCoverage {
  const holdingSumByAccount = new Map<string, number>();
  const holdingAccountById = new Map<
    string,
    Pick<HoldingJoinRow, "accountName" | "source">
  >();
  const accountsWithHoldings = new Set<string>();

  for (const holding of holdings) {
    if (!holding.isActive) continue;
    const acctId = holding.accountId ?? holding.manualAccountId;
    if (!acctId) continue;
    const derivedValue =
      holding.quantity !== null && holding.price !== null
        ? holding.quantity * holding.price
        : null;
    const value = holding.value ?? derivedValue;
    if (value === null || !Number.isFinite(value)) continue;
    accountsWithHoldings.add(acctId);
    holdingAccountById.set(acctId, {
      accountName: holding.accountName,
      source: holding.source,
    });
    holdingSumByAccount.set(
      acctId,
      (holdingSumByAccount.get(acctId) ?? 0) + value,
    );
  }

  let total = 0;
  let accountsWithoutHoldings = 0;

  const coverageAccounts: InvestmentAccountCoverageItem[] = accounts.map((acct) => {
    const hasHoldings = accountsWithHoldings.has(acct.id);
    if (hasHoldings) {
      const holdingValue =
        Math.round(((holdingSumByAccount.get(acct.id) ?? 0) + Number.EPSILON) * 100) / 100;
      total += holdingValue;
      return {
        ...acct,
        holdingValue,
        displayValue: holdingValue,
        valueSource: "holdings" as const,
      };
    } else {
      accountsWithoutHoldings++;
      const bal = acct.balance ?? 0;
      total += bal;
      return {
        ...acct,
        holdingValue: null,
        displayValue: bal,
        valueSource: "account-balance" as const,
      };
    }
  });

  const knownAccountIds = new Set(accounts.map((account) => account.id));
  for (const [accountId, holdingValueRaw] of holdingSumByAccount) {
    if (knownAccountIds.has(accountId)) continue;
    const holdingValue =
      Math.round((holdingValueRaw + Number.EPSILON) * 100) / 100;
    const metadata = holdingAccountById.get(accountId);
    total += holdingValue;
    coverageAccounts.push({
      id: accountId,
      name: metadata?.accountName ?? "Investment Account",
      source: metadata?.source ?? "plaid",
      type: null,
      subtype: null,
      balance: null,
      currency: "USD",
      holdingValue,
      displayValue: holdingValue,
      valueSource: "holdings",
    });
  }

  return {
    accounts: coverageAccounts,
    total: Math.round((total + Number.EPSILON) * 100) / 100,
    accountsWithoutHoldings,
  };
}

export interface InvestmentsPage {
  total: number;
  dayChange: { amount: number; pct: number } | null; // vs the prior snapshot day
  byClass: { label: string; holdings: HoldingRow[]; subtotal: number }[];
  topMovers: {
    id: string;
    name: string;
    ticker: string | null;
    changePct: number;
  }[] | null;
  balanceHistory: { date: string; value: number }[];
}

/**
 * Fixed slot order so the allocation view never reorders classes as holdings
 * come and go — the same invariant the chart palette applies to categories.
 * "Other" and "Unclassified" always sort last.
 */
const ASSET_CLASS_ORDER = [
  "Stocks",
  "Funds",
  "Bonds",
  "Cash",
  "Crypto",
  "Other",
  "Unclassified",
] as const;

const SECURITY_TYPE_TO_CLASS: Record<string, (typeof ASSET_CLASS_ORDER)[number]> = {
  equity: "Stocks",
  etf: "Funds",
  "mutual fund": "Funds",
  "fixed income": "Bonds",
  cash: "Cash",
  cryptocurrency: "Crypto",
  derivative: "Other",
  loan: "Other",
  other: "Other",
};

export interface ManualHoldingInput {
  accountSource: "plaid" | "manual";
  accountId: string;
  securityName: string;
  ticker: string | null;
  securityType: string | null;
  quantity: number;
  price: number;
  asOf: string; // YYYY-MM-DD, not more than a day past the server's UTC date
  currency: string;
}

export type ManualHoldingResult =
  | { ok: true; value: ManualHoldingInput }
  | { ok: false; error: string };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const KNOWN_SECURITY_TYPES = new Set([
  "equity",
  "etf",
  "mutual fund",
  "fixed income",
  "cash",
  "cryptocurrency",
  "derivative",
  "loan",
  "other",
]);

function parseHoldingIdentity(
  body: Record<string, unknown>,
): { ok: true; accountSource: "plaid" | "manual"; accountId: string; securityName: string } | { ok: false; error: string } {
  const accountSource = body.accountSource;
  if (accountSource !== "plaid" && accountSource !== "manual") {
    return { ok: false, error: "accountSource must be 'plaid' or 'manual'" };
  }
  const accountId = typeof body.accountId === "string" ? body.accountId : "";
  if (!accountId) return { ok: false, error: "accountId is required" };
  const securityName = typeof body.securityName === "string" ? body.securityName.trim() : "";
  if (!securityName || securityName.length > 160) {
    return { ok: false, error: "securityName must be between 1 and 160 characters" };
  }
  return { ok: true, accountSource, accountId, securityName };
}

/**
 * Validates a manually-entered holding. A manual value must never claim
 * market freshness it doesn't have, so quantity, price, and as-of date are
 * all required — there is no "leave it blank and we'll estimate" path.
 */
export function normalizeManualHolding(
  body: unknown,
  today: string,
): ManualHoldingResult {
  const b = (body ?? {}) as Record<string, unknown>;

  const identity = parseHoldingIdentity(b);
  if (!identity.ok) return identity;
  const { accountSource, accountId, securityName } = identity;

  const ticker =
    typeof b.ticker === "string" && b.ticker.trim().length > 0
      ? b.ticker.trim().slice(0, 16)
      : null;

  const securityType =
    typeof b.securityType === "string" && KNOWN_SECURITY_TYPES.has(b.securityType)
      ? b.securityType
      : null;

  const quantity = b.quantity;
  if (typeof quantity !== "number" || !Number.isFinite(quantity) || quantity <= 0) {
    return { ok: false, error: "quantity must be a positive number" };
  }

  const price = b.price;
  if (typeof price !== "number" || !Number.isFinite(price) || price < 0) {
    return { ok: false, error: "price must be a non-negative number" };
  }

  const asOf = b.asOf;
  if (typeof asOf !== "string" || !DATE_RE.test(asOf)) {
    return { ok: false, error: "asOf must be a YYYY-MM-DD date" };
  }
  // `today` is the server's UTC date; the client defaults this field to its
  // own local date, which can run up to a day ahead of UTC (any timezone
  // east of it). Allow one extra day so that default doesn't self-reject.
  if (asOf > addDays(today, 1)) {
    return { ok: false, error: "asOf cannot be in the future" };
  }

  const currency =
    typeof b.currency === "string" && /^[A-Z]{3}$/.test(b.currency) ? b.currency : "USD";

  return {
    ok: true,
    value: { accountSource, accountId, securityName, ticker, securityType, quantity, price, asOf, currency },
  };
}

export interface InvestmentTransactionRow {
  date: string;
  amount: number; // Plaid sign: positive = debited from the account
  txnSubtype: string | null;
  accountId?: string | null;
  txnType?: string | null;
  currency?: string | null; // null => the provider did not say
  securityId?: string | null;
  securityName?: string | null;
  ticker?: string | null;
}

/**
 * Money entering or leaving the account from outside it — never a buy or
 * sell, which only move value between cash and holdings inside the account.
 * See lib/investment-performance.ts for why this distinction is what makes
 * time-weighted return possible.
 */
const EXTERNAL_FLOW_SUBTYPES = new Set(["deposit", "withdrawal", "contribution", "distribution"]);

/**
 * Maps Plaid's sign (positive = debited/outflow) onto the performance
 * module's convention (positive = added to the portfolio) by negating it.
 */
export function externalFlowsFromTransactions(
  rows: InvestmentTransactionRow[],
): { date: string; amount: number }[] {
  return rows
    .filter((r) => r.txnSubtype != null && EXTERNAL_FLOW_SUBTYPES.has(r.txnSubtype))
    .map((r) => ({ date: r.date, amount: -r.amount }));
}

export function classifySecurityType(securityType: string | null): string {
  if (!securityType) return "Unclassified";
  return SECURITY_TYPE_TO_CLASS[securityType.toLowerCase()] ?? "Other";
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function effectiveValue(h: HoldingJoinRow): number {
  if (h.value != null) return h.value;
  if (h.quantity != null && h.price != null) return round2(h.quantity * h.price);
  return 0;
}

/** First vs last snapshot by date for one holding; null without at least two points. */
function periodChangePctFor(
  holdingId: string,
  snapshots: HoldingSnapshotRow[],
): number | null {
  const rows = snapshots
    .filter((s) => s.holdingId === holdingId && s.price != null)
    .sort((a, b) => a.snapshotDate.localeCompare(b.snapshotDate));
  if (rows.length < 2) return null;
  const first = rows.at(0)!.price as number;
  const last = rows.at(-1)!.price as number;
  if (first === 0) return null;
  return round2(((last - first) / first) * 100);
}

/**
 * One independently valued slice of the portfolio: a connected account, whose
 * holdings are snapshotted together, or a single manual holding.
 */
interface ValueSeries {
  accountId: string | null;
  values: Map<string, number>;
  firstDate: string;
  lastDate: string;
  /** Still held, so its last known value stays valid after its last snapshot. */
  open: boolean;
}

/** Snapshot rows grouped into the slices that are synced (or typed) together. */
function valueSeries(
  holdings: HoldingJoinRow[],
  snapshots: HoldingSnapshotRow[],
): ValueSeries[] {
  const holdingById = new Map(holdings.map((h) => [h.id, h]));
  const keyFor = (h: HoldingJoinRow | undefined, holdingId: string) =>
    h?.source === "plaid" && h.accountId ? `account:${h.accountId}` : `holding:${holdingId}`;
  const openKeys = new Set(
    holdings.filter((h) => h.isActive).map((h) => keyFor(h, h.id)),
  );

  const byKey = new Map<string, ValueSeries>();
  for (const s of snapshots) {
    if (s.value == null) continue;
    const holding = holdingById.get(s.holdingId);
    const key = keyFor(holding, s.holdingId);
    let series = byKey.get(key);
    if (!series) {
      series = {
        accountId: holding?.accountId ?? holding?.manualAccountId ?? null,
        values: new Map(),
        firstDate: s.snapshotDate,
        lastDate: s.snapshotDate,
        open: openKeys.has(key),
      };
      byKey.set(key, series);
    }
    series.values.set(s.snapshotDate, (series.values.get(s.snapshotDate) ?? 0) + s.value);
    if (s.snapshotDate < series.firstDate) series.firstDate = s.snapshotDate;
    if (s.snapshotDate > series.lastDate) series.lastDate = s.snapshotDate;
  }
  return [...byKey.values()];
}

/**
 * Every slice's value on every portfolio date, or null where it is not part of
 * the portfolio. A slice with no snapshot that day keeps its last known value:
 * one brokerage failing to sync must not read as that money disappearing.
 */
function carriedValues(series: ValueSeries[]): { dates: string[]; carried: (number | null)[][] } {
  const dates = [...new Set(series.flatMap((s) => [...s.values.keys()]))].sort((a, b) =>
    a.localeCompare(b),
  );
  const carried = series.map((s) => {
    let last: number | null = null;
    return dates.map((date) => {
      last = s.values.get(date) ?? last;
      return date > s.lastDate && !s.open ? null : last;
    });
  });
  return { dates, carried };
}

/** Portfolio total by distinct snapshot date. */
function totalsByDate(
  dates: string[],
  carried: (number | null)[][],
): { date: string; value: number }[] {
  return dates.map((date, index) => ({
    date,
    value: round2(carried.reduce((sum, values) => sum + (values[index] ?? 0), 0)),
  }));
}

/**
 * Change between the two newest dates, over slices held on both. A newly linked
 * account is not a gain and a closed one is not a loss.
 */
function latestDayChange(carried: (number | null)[][], dateCount: number): InvestmentsPage["dayChange"] {
  if (dateCount < 2) return null;
  let previous = 0;
  let latest = 0;
  for (const values of carried) {
    const before = values[dateCount - 2];
    const after = values[dateCount - 1];
    if (before == null || after == null) continue;
    previous += before;
    latest += after;
  }
  previous = round2(previous);
  latest = round2(latest);
  if (previous === 0) return null;
  return {
    amount: round2(latest - previous),
    pct: round2(((latest - previous) / previous) * 100),
  };
}

/**
 * External flows that match `balanceHistory`, for time-weighted return.
 *
 * Recorded deposits and withdrawals count only while their account is part of
 * the valued history. An account joining or leaving that history moves its
 * whole value in or out, which would otherwise be reported as performance.
 */
export function portfolioExternalFlows(
  holdings: HoldingJoinRow[],
  snapshots: HoldingSnapshotRow[],
  transactions: InvestmentTransactionRow[],
): { date: string; amount: number }[] {
  const series = valueSeries(holdings, snapshots);
  const { dates, carried } = carriedValues(series);
  const flows: { date: string; amount: number }[] = [];
  const windows = new Map<string, { from: string; to: string | null }[]>();

  series.forEach((s, index) => {
    const values = carried[index]!;
    const start = dates.indexOf(s.firstDate);
    if (start > 0) flows.push({ date: s.firstDate, amount: values[start]! });
    const end = values.findIndex((value, i) => i > start && value === null);
    if (end > 0) flows.push({ date: dates[end]!, amount: -values[end - 1]! });
    if (s.accountId) {
      const list = windows.get(s.accountId) ?? [];
      list.push({ from: s.firstDate, to: end > 0 ? dates[end - 1]! : null });
      windows.set(s.accountId, list);
    }
  });

  const recorded = transactions.filter((t) => {
    if (!t.accountId) return true;
    return (windows.get(t.accountId) ?? []).some(
      (w) => t.date > w.from && (w.to === null || t.date <= w.to),
    );
  });
  return [...flows, ...externalFlowsFromTransactions(recorded)];
}

export function buildInvestmentsPage(
  holdings: HoldingJoinRow[],
  snapshots: HoldingSnapshotRow[],
): InvestmentsPage {
  const active = holdings.filter((h) => h.isActive);
  const total = round2(active.reduce((sum, h) => sum + effectiveValue(h), 0));

  const rows: HoldingRow[] = active.map((h) => ({
    ...h,
    weightPct: total === 0 ? 0 : round2((effectiveValue(h) / total) * 100),
    periodChangePct: periodChangePctFor(h.id, snapshots),
  }));

  const byClassMap = new Map<string, HoldingRow[]>();
  for (const row of rows) {
    const label = classifySecurityType(row.securityType);
    const list = byClassMap.get(label) ?? [];
    list.push(row);
    byClassMap.set(label, list);
  }

  const byClass = ASSET_CLASS_ORDER.filter((label) => byClassMap.has(label)).map((label) => {
    const classHoldings = [...byClassMap.get(label)!].sort(
      (a, b) => effectiveValue(b) - effectiveValue(a),
    );
    return {
      label,
      holdings: classHoldings,
      subtotal: round2(classHoldings.reduce((sum, h) => sum + effectiveValue(h), 0)),
    };
  });

  const movers = rows
    .filter((r) => r.periodChangePct != null)
    .sort((a, b) => Math.abs(b.periodChangePct as number) - Math.abs(a.periodChangePct as number))
    .slice(0, 5)
    .map((r) => ({
      // The holding id is the stable key: the same security (name+ticker) can
      // exist in several accounts, so name/ticker alone would collide.
      id: r.id,
      name: r.securityName,
      ticker: r.ticker,
      changePct: r.periodChangePct as number,
    }));

  const { dates, carried } = carriedValues(valueSeries(holdings, snapshots));

  return {
    total,
    dayChange: latestDayChange(carried, dates.length),
    byClass,
    topMovers: movers.length > 0 ? movers : null,
    balanceHistory: totalsByDate(dates, carried),
  };
}
