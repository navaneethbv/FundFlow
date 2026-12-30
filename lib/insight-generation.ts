import type { SupabaseClient } from "@supabase/supabase-js";
import { loadCanonicalProjection, monthWindow } from "@/lib/finance-query";
import { loadRecurringData } from "@/lib/recurring-data";
import { loadGoalsPageData } from "@/lib/goals-data";
import { generateInsights, type Insight } from "@/lib/insight-generators";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { addDays, parseDate } from "@/lib/date-utils";
import { fetchAllRows } from "@/lib/paged-query";

const ACTIVITY_LIMIT = 5_000;
const OUTLOOK_DAYS = 14;
/** An older balance says nothing reliable about whether a bill is covered. */
const BALANCE_MAX_AGE_DAYS = 5;

type RecurringPageData = Awaited<ReturnType<typeof loadRecurringData>>;
interface AccountRow {
  id: string;
  name: string | null;
  type: string | null;
  current_balance: number | string | null;
  iso_currency_code: string | null;
  updated_at: string | null;
}

/** Fresh cash balances with the known bills and income of the next two weeks. */
function cashOutlook(accounts: AccountRow[], months: RecurringPageData[], today: string) {
  const until = addDays(today, OUTLOOK_DAYS);
  const accountByStream = new Map(
    months.flatMap((month) => (month.allStreams ?? []).map((stream) => [stream.id, stream.accountId] as const)),
  );
  const upcoming = months
    .flatMap((month) => month.view.occurrences)
    .filter((item) => item.status === "upcoming" && item.dueDate >= today && item.dueDate <= until);
  return accounts.flatMap((account) => {
    if (account.type !== "depository" || account.current_balance == null || !account.updated_at) return [];
    if (account.updated_at.slice(0, 10) < addDays(today, -BALANCE_MAX_AGE_DAYS)) return [];
    const events = upcoming
      .filter((item) => accountByStream.get(item.sourceId) === account.id)
      .map((item) => ({
        name: item.merchant,
        date: item.dueDate,
        amount: item.isIncome ? -item.amount : item.amount,
      }));
    return [{
      accountId: account.id,
      name: account.name ?? "Account",
      balance: Number(account.current_balance),
      events,
    }];
  });
}

/** US-dollar cash accounts with the date each one last moved. */
function cashAccounts(
  accounts: (AccountRow & { created_at: string })[],
  activity: { account_id: string | null; date: string }[],
) {
  const lastActivity = new Map<string, string>();
  // Even excluded, pending and transfer rows establish account activity.
  for (const row of activity) {
    if (row.account_id && row.date > (lastActivity.get(row.account_id) ?? ""))
      lastActivity.set(row.account_id, row.date);
  }
  return accounts
    .filter(
      (account) =>
        account.type === "depository" && account.iso_currency_code === "USD",
    )
    .map((account) => ({
      id: account.id,
      name: account.name ?? "Account",
      balance:
        account.current_balance == null
          ? null
          : Number(account.current_balance),
      opened: account.created_at.slice(0, 10),
      lastActivity: lastActivity.get(account.id) ?? null,
    }));
}

/** Signals that add amounts together, so only valid when every account is in USD. */
function usdOnlyInputs(
  recurring: RecurringPageData,
  nextRecurring: RecurringPageData | null,
  goals: Awaited<ReturnType<typeof loadGoalsPageData>>["goals"],
  accounts: AccountRow[],
  netWorthRows: { snapshot_month: unknown; assets: unknown; liabilities: unknown }[],
  today: string,
) {
  const expenses = recurring.view.totals?.expenses;
  return {
    bills: recurring.view.occurrences
      .filter((bill) => !bill.isIncome)
      .map((bill) => ({
        id: bill.sourceId,
        name: bill.merchant,
        amount: bill.amount,
        dueDate: bill.dueDate,
        overdue: bill.status === "overdue",
      })),
    reserves: goals
      .filter((goal) => goal.goal_type === "save_up" && goal.spending_reduces)
      .map((goal) => ({
        id: goal.id,
        name: goal.name,
        target: goal.target_amount,
        funded: goal.funded_amount,
      })),
    cashOutlook: cashOutlook(accounts, nextRecurring ? [recurring, nextRecurring] : [recurring], today),
    monthlyCommitments: expenses ? expenses.paid + expenses.remaining : null,
    netWorthHistory: netWorthRows.map((row) => ({
      month: String(row.snapshot_month).slice(0, 7),
      value: Number(row.assets) - Number(row.liabilities),
    })),
  };
}

/** Caller supplies the cookie client for reads, or the cron's scoped service client. */
export async function loadGeneratedInsights(
  supabase: SupabaseClient,
  userId: string,
  today: string,
): Promise<Insight[]> {
  if (!isFeatureEnabled("insightGenerators")) return [];
  const month = today.slice(0, 7);
  const outlookMonth = addDays(today, OUTLOOK_DAYS).slice(0, 7);
  const window = { ...monthWindow(month, 3), endExclusive: addDays(today, 1) };
  const [projection, recurring, goals, accountsResult, activity, netWorthResult, nextRecurring] = await Promise.all([
    loadCanonicalProjection(supabase, {
      scope: { kind: "mine", ownerUserId: userId },
      window,
      excludePending: true,
      maxRows: 5000,
    }),
    loadRecurringData(supabase, { userId, anchorMonth: month, today }),
    loadGoalsPageData(supabase, userId, parseDate(today)),
    supabase
      .from("accounts")
      .select("id,name,type,current_balance,iso_currency_code,created_at,updated_at")
      .eq("user_id", userId)
      .limit(1000),
    fetchAllRows<{ account_id: string | null; date: string }>((from, to) =>
      supabase.from("transactions").select("account_id,date")
        .eq("user_id", userId).gte("date", addDays(today, -60)).lte("date", today)
        .order("date").order("id").range(from, to),
    { maxRows: ACTIVITY_LIMIT + 1 }),
    supabase
      .from("net_worth_snapshots")
      .select("snapshot_month,assets,liabilities")
      .eq("user_id", userId)
      .lte("snapshot_month", today)
      .order("snapshot_month", { ascending: true })
      .limit(1000),
    // Late in the month, the next two weeks reach into the following one.
    outlookMonth === month
      ? Promise.resolve(null)
      : loadRecurringData(supabase, { userId, anchorMonth: outlookMonth, today }),
  ]);
  if (netWorthResult.error) throw netWorthResult.error;
  if (accountsResult.error) throw accountsResult.error;
  if (projection.truncated || accountsResult.data?.length === 1000 || activity.length > ACTIVITY_LIMIT)
    throw new Error(
      "Insight input limit reached; no partial signals generated",
    );
  const accounts = accountsResult.data ?? [];
  const allUsd = accounts.every(
    (account) => account.iso_currency_code === "USD",
  );
  const transactions = projection.transactions.filter(
    (row) =>
      projection.currencyByAccountId.get(
        row.accountId ?? row.manualAccountId ?? "",
      ) === "USD",
  );
  return generateInsights({
    today,
    historyStart: window.start,
    transactions,
    // The recurring loader combines currencies; refuse monetary signals for mixed account sets.
    ...(allUsd
      ? usdOnlyInputs(recurring, nextRecurring, goals.goals, accounts, netWorthResult.data ?? [], today)
      : { bills: [], reserves: [] }),
    accounts: cashAccounts(accounts, activity),
    accountNames: new Map(accounts.map((account) => [account.id as string, account.name ?? "Account"])),
  });
}

/** In-app journal only: deliberately bypass outbound push and email delivery. */
export async function persistGeneratedInsights(
  writer: SupabaseClient,
  userId: string,
  insights: Insight[],
  preferences: Record<string, unknown> | null,
): Promise<void> {
  if (!isFeatureEnabled("insightGenerators")) return;
  const rows = insights
    .filter((item) => preferences?.[item.type] === true)
    .map((item) => ({
      user_id: userId,
      type: item.type,
      subject_key: item.subjectKey,
      title: item.details.title.slice(0, 160),
      body: item.details.body.slice(0, 500),
      severity: [
        "double_charge",
        "bill_overdue",
        "goal_reserve_depleted",
        "bill_not_covered",
      ].includes(item.type)
        ? "warning"
        : "info",
    }));
  if (!rows.length) return;
  const { error } = await writer
    .from("notifications")
    .upsert(rows, {
      onConflict: "user_id,type,subject_key",
      ignoreDuplicates: true,
    });
  if (error) throw error;
}
