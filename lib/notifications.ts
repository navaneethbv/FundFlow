import { addDays, parseDate } from "@/lib/date-utils";
import { brokenBankDetails, brokenBankSubjectKey, requiresPlaidUserAction } from "@/lib/plaid-item-health";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { loadGeneratedInsights, persistGeneratedInsights } from "@/lib/insight-generation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/service";
import { buildNotification, shouldSendAlert, type AlertType, type AlertPreferences } from "@/lib/planning";
import { getDashboardData } from "@/lib/dashboard";
import { getGoals } from "@/lib/goals";
import { detectNetWorthMilestones } from "@/lib/insights";
import { sendPushToUser } from "@/lib/push";
import { formatCurrency } from "@/lib/format";
import { logError } from "@/lib/log";
import { runSequentially } from "@/lib/async";

/** A Postgres unique-violation (SQLSTATE 23505) means another run claimed it. */
function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    ((error as { code?: unknown }).code === "23505" ||
      ((error as { message?: unknown }).message?.toString() ?? "").includes(
        "duplicate key",
      ))
  );
}

/**
 * Creates and inserts a notification into the database if the user has opted in
 * and the event is not a duplicate.
 *
 * Dedupe contract: the default `window` mode preserves the legacy day/month
 * window and optional subject matching. `exact` mode stores `subjectKey` in the
 * `subject_key` column and suppresses an existing `(user_id, type, subject_key)`
 * row, with the partial unique index handling concurrent runs. Use exact mode
 * only for events whose key represents the event identity, such as a goal id,
 * a monthly category key, or a transaction id.
 */
export type NotificationDedupe = "window" | "exact";

type NotificationDetails = { title: string; body: string };
type TryNotify = (
  type: AlertType,
  details: NotificationDetails,
  subjectKey?: string,
) => Promise<unknown>;
type NotificationDashboardData = Awaited<ReturnType<typeof getDashboardData>>;

async function notifyLowCashForecast(
  dashboardData: NotificationDashboardData,
  today: string,
  tryNotify: TryNotify,
): Promise<void> {
  const forecast = dashboardData.cashFlowForecast;
  if (!forecast?.lowBalanceRisk) return;
  await tryNotify(
    "low_cash_forecast",
    {
      title: "Low cash forecast",
      body: `Your projected balance is expected to drop to a low of ${formatCurrency(forecast.lowestBalance)} in the next 30 days.`,
    },
    `low_cash_forecast:${addDays(today, -((parseDate(today).getUTCDay() + 6) % 7))}`,
  );
}

async function notifyBudgetEnvelopes(
  dashboardData: NotificationDashboardData,
  currentMonth: string,
  tryNotify: TryNotify,
): Promise<void> {
  await runSequentially(dashboardData.budgetEnvelopes ?? [], async (envelope) => {
    if (envelope.status !== "over") return;
    const exceeded = envelope.spent - envelope.monthlyLimit;
    await tryNotify(
      "budget_exceeded",
      {
        title: `Budget exceeded: ${envelope.category}`,
        body: `You have exceeded your monthly budget for ${envelope.category} by ${formatCurrency(exceeded)}.`,
      },
      `budget_exceeded:${envelope.category}:${currentMonth}`,
    );
  });
}

async function notifyReachedGoals(
  supabase: ReturnType<typeof createServiceClient>,
  userId: string,
  tryNotify: TryNotify,
): Promise<void> {
  const goals = await getGoals(supabase, userId);
  await runSequentially(goals, async (goal) => {
    if (goal.saved_amount < goal.target_amount) return;
    await tryNotify(
      "goal_reached",
      {
        title: `Goal reached: ${goal.name}`,
        body: `Congratulations! You have reached your target of ${formatCurrency(goal.target_amount)} for ${goal.name}.`,
      },
      `goal_reached:${goal.id}`,
    );
  });
}

async function notifyNetWorthMilestones(
  supabase: ReturnType<typeof createServiceClient>,
  userId: string,
  dashboardData: NotificationDashboardData,
  tryNotify: TryNotify,
): Promise<void> {
  try {
    const { data: achievedRows } = await supabase
      .from("milestones")
      .select("key")
      .eq("user_id", userId);
    const milestones = detectNetWorthMilestones({
      history: dashboardData.netWorthHistory.map((row) => ({
        month: row.month,
        netWorth: row.netWorth,
      })),
      achieved: (achievedRows ?? []).map((row) => row.key as string),
    });
    await runSequentially(milestones, async (milestone) => {
      const { error: claimError } = await supabase.from("milestones").insert({
        user_id: userId,
        key: milestone.key,
        title: milestone.title,
      });
      if (claimError) return;
      await tryNotify(
        "milestone",
        { title: milestone.title, body: milestone.body },
        milestone.key,
      );
    });
  } catch (milestoneError) {
    logError("notifications.milestones", milestoneError);
  }
}

// A broken connection stays broken until the user re-links it, so the subject
// key carries the day: under `exact` dedupe an id-only key would alert once
// ever, and the daily digest (which force-includes broken_bank) would go
// silent with it. This keeps the legacy once-per-day cadence.
async function notifyBrokenBanks(
  supabase: ReturnType<typeof createServiceClient>,
  userId: string,
  today: string,
  tryNotify: TryNotify,
): Promise<void> {
  const { data: items } = await supabase
    .from("plaid_items")
    .select("id, institution_name, status, error_code")
    .eq("user_id", userId);

  await runSequentially(items ?? [], async (item) => {
    if (item.status !== "error" || !requiresPlaidUserAction(item.error_code)) return;
    await tryNotify(
      "broken_bank",
      brokenBankDetails(item.institution_name, item.error_code),
      brokenBankSubjectKey(item.id, today),
    );
  });
}

async function notificationExists(
  supabase: ReturnType<typeof createServiceClient>,
  userId: string,
  type: AlertType,
  subjectKey: string | undefined,
  dedupe: NotificationDedupe,
): Promise<boolean> {
  if (subjectKey && dedupe === "exact") {
    const { data, error } = await supabase
      .from("notifications")
      .select("id")
      .eq("user_id", userId)
      .eq("type", type)
      .eq("subject_key", subjectKey)
      .maybeSingle();
    if (error) throw error;
    return Boolean(data);
  }
  const now = new Date();
  const startRange =
    type === "budget_exceeded"
      ? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString()
      : new Date(
          Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
        ).toISOString();
  const { data, error } = await supabase
    .from("notifications")
    .select("id, title, body")
    .eq("user_id", userId)
    .eq("type", type)
    .gte("created_at", startRange);
  if (error) throw error;
  if (!data || data.length === 0) return false;
  if (!subjectKey) return true;
  const lowerSubject = subjectKey.toLowerCase();
  return data.some(
    (notification) =>
      notification.title.toLowerCase().includes(lowerSubject) ||
      notification.body.toLowerCase().includes(lowerSubject),
  );
}

function notificationRow(type: AlertType, details: NotificationDetails) {
  const shape = buildNotification(type, details);
  return { type: shape.type, severity: shape.severity, title: shape.title, body: shape.body, read_at: null };
}

async function insertNotification(
  supabase: ReturnType<typeof createServiceClient>,
  userId: string,
  type: AlertType,
  details: { title: string; body: string },
  subjectKey: string | undefined,
  dedupe: NotificationDedupe,
) {
  const shape = notificationRow(type, details);
  const { data: inserted, error: insertError } = await supabase
    .from("notifications")
    .insert({
      user_id: userId,
      ...shape,
      subject_key: dedupe === "exact" ? subjectKey ?? null : null,
    })
    .select()
    .single();
  if (insertError) {
    if (subjectKey && dedupe === "exact" && isUniqueViolation(insertError)) {
      return null;
    }
    throw insertError;
  }
  void sendPushToUser(userId, { title: shape.title, body: shape.body });
  return inserted;
}

export async function createNotification(
  userId: string,
  type: AlertType,
  details: { title: string; body: string },
  subjectKey?: string,
  dedupe: NotificationDedupe = "window",
) {
  const supabase = createServiceClient();

  // 1. Fetch user's alert preferences. A missing row (PGRST116) means
  // "never configured" and gets defaults; any other failure must throw
  // (A-13) rather than silently notifying against default prefs.
  const { data: prefs, error: prefsError } = await supabase
    .from("alert_preferences")
    .select("*")
    .eq("user_id", userId)
    .single();
  if (prefsError && (prefsError as { code?: string }).code !== "PGRST116") throw prefsError;

  const preferences = prefs || {
    broken_bank: true,
    budget_exceeded: true,
    goal_reached: true,
    large_transaction: false,
    low_cash_forecast: true,
  };

  if (type !== "broken_bank" && !shouldSendAlert(type, preferences)) return null;
  if (await notificationExists(supabase, userId, type, subjectKey, dedupe)) {
    return null;
  }
  return insertNotification(supabase, userId, type, details, subjectKey, dedupe);
}

export interface NotificationCandidate {
  type: AlertType;
  subjectKey: string;
  details: NotificationDetails;
}

/** One preference snapshot and one conflict-safe insert for a sync page. */
export async function createNotificationsBatch(
  userId: string,
  candidates: NotificationCandidate[],
  prefs: AlertPreferences | null,
) {
  const preferences = prefs ?? { large_transaction: false };
  const unique = new Map<string, NotificationCandidate>();
  for (const candidate of candidates) {
    if (shouldSendAlert(candidate.type, preferences)) {
      unique.set(JSON.stringify([candidate.type, candidate.subjectKey]), candidate);
    }
  }
  if (!unique.size) return [];
  const rows = [...unique.values()].map(({ type, subjectKey, details }) => ({
    user_id: userId, ...notificationRow(type, details), subject_key: subjectKey,
  }));
  const { data, error } = await createServiceClient().from("notifications")
    .upsert(rows, { onConflict: "user_id,type,subject_key", ignoreDuplicates: true })
    .select();
  if (error) throw error;
  for (const row of data ?? []) {
    void sendPushToUser(userId, { title: row.title, body: row.body });
  }
  return data ?? [];
}

/**
 * Runs planning checks for the user and generates notifications for budget exceed,
 * low cash forecast, goal reached, and broken bank connections.
 *
 * `today` is the viewer's calendar day in their profile timezone (M-11).
 */
export async function processNotificationsForUser(userId: string, today = new Date().toISOString().slice(0, 10)) {
  const supabase = createServiceClient();
  const currentMonth = today.slice(0, 7);

  const tryNotify: TryNotify = (type, details, subjectKey) =>
    createNotification(userId, type, details, subjectKey, "exact").catch((error) =>
      logError(`notifications.${type}`, error),
    );

  const dashboardData = await getDashboardData(
    supabase,
    undefined,
    currentMonth,
    userId,
  );

  await notifyLowCashForecast(dashboardData, today, tryNotify);
  await notifyBudgetEnvelopes(dashboardData, currentMonth, tryNotify);
  await notifyReachedGoals(supabase, userId, tryNotify);
  await notifyNetWorthMilestones(supabase, userId, dashboardData, tryNotify);
  await notifyBrokenBanks(supabase, userId, today, tryNotify);
  if (isFeatureEnabled("insightGenerators")) {
    const { data: preferences, error } = await supabase.from("alert_preferences").select("*").eq("user_id", userId).maybeSingle();
    if (error) throw error;
    await persistGeneratedInsights(supabase, userId, await loadGeneratedInsights(supabase, userId, today), preferences);
  }
}

/**
 * Unread count for the top-bar bell (Phase 1). Takes the caller's own
 * RLS-bound client (not the service client) since this always runs for the
 * signed-in user reading their own notifications. Fails open to 0 so a
 * transient query error never breaks the shell chrome.
 */
export async function getUnreadNotificationCount(
  supabase: SupabaseClient,
  userId: string,
): Promise<number> {
  const { count, error } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .is("read_at", null);
  if (error) return 0;
  return count ?? 0;
}
