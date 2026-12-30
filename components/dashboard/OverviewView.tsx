import Disclosure from "@/components/ui/Disclosure";
import DashboardWidgetGrid, {
  type DashboardWidgetGridData,
} from "@/components/dashboard/DashboardWidgetGrid";
import { dashboardHref, withExtraParams } from "@/components/dashboard/dashboard-view";
import LedgerStrip from "@/components/dashboard/LedgerStrip";
import RecentActivity from "@/components/dashboard/RecentActivity";
import {
  normalizeWidgetPrefs,
  visibleWidgets,
} from "@/lib/dashboard-widgets";
import { loadOverviewWidgetData } from "@/lib/dashboard-widgets-data";
import type { AccountSummary } from "@/lib/dashboard";
import { formatMonth } from "@/lib/format";
import { dateKeyInTimezone } from "@/lib/report-period";
import type { GoalSummaryItem } from "@/lib/goal-summary";
import { createClient } from "@/lib/supabase/server";
import { isFeatureEnabled } from "@/lib/feature-flags";
import type { ComponentProps } from "react";

/**
 * The Phase 8 overview: the customizable widget grid, as a sibling of
 * MonitorView / PlanView / WealthView so `app/dashboard/page.tsx` stays the
 * orchestrator its own test insists on.
 *
 * It owns the one query the grid needs beyond what the page already loaded, so
 * the other three views never pay for it.
 */
export default async function OverviewView({
  prefsRaw,
  data,
  goals,
  recent,
  accountNames,
  accounts,
  userId,
  household,
  month,
  today: propToday,
  selectedAccountId,
  selectedLedgerAccountId,
  extraParams,
}: Readonly<{
  prefsRaw: unknown;
  data: Omit<DashboardWidgetGridData, "investments">;
  goals: GoalSummaryItem[];
  recent: ComponentProps<typeof RecentActivity>["transactions"];
  accountNames: Map<string, string>;
  accounts: AccountSummary[];
  userId: string;
  household: boolean;
  month: string;
  today?: string;
  selectedAccountId?: string;
  selectedLedgerAccountId?: string;
  extraParams?: Record<string, string | undefined>;
}>) {
  const today = propToday ?? dateKeyInTimezone(new Date(), null);
  const supabase = await createClient();
  const prefs = normalizeWidgetPrefs(prefsRaw);
  const monthLabel = formatMonth(month);
  const loaded = await loadOverviewWidgetData(supabase, {
    month,
    today,
    userId,
    household,
    visible: visibleWidgets(prefs),
    accounts,
    // Kept as two separate ids on purpose: the widget's pick must never stand
    // in for the dashboard-wide filter, which also feeds the other widgets.
    selectedAccountId,
    ledgerAccountId: selectedLedgerAccountId,
  });

  const buildLedgerAccountHref = (accountId: string | undefined) =>
    withExtraParams(
      dashboardHref({ view: "overview", accountId: selectedAccountId, month }),
      { ...extraParams, ledgerAccount: accountId },
    );

  return (
    <>
      <DashboardWidgetGrid
        prefs={prefs}
        advancedLayout={isFeatureEnabled("dashboardWidgetLayout")}
        data={{ ...data, investments: loaded.investments }}
        goals={goals}
        cumulativeSpend={loaded.cumulativeSpend.days}
        spendByCurrency={loaded.cumulativeSpend.byCurrency}
        monthLabel={loaded.cumulativeSpend.monthLabel}
        previousMonthLabel={loaded.cumulativeSpend.previousMonthLabel}
        recentTransactions={recent}
        accountNames={accountNames}
        viewerId={userId}
        month={month}
        today={today}
      />
      {loaded.ledgerStrip.account && (
        <Disclosure title="Account activity" open={Boolean(selectedLedgerAccountId)}><LedgerStrip
          ticks={loaded.ledgerStrip.ticks}
          accountName={loaded.ledgerStrip.account.name ?? "Account"}
          accountMask={loaded.ledgerStrip.account.mask}
          month={month}
          monthLabel={monthLabel}
          currency={loaded.ledgerStrip.currency}
          accountId={loaded.ledgerStrip.account.id}
          accounts={loaded.ledgerStrip.accounts}
          buildAccountHref={buildLedgerAccountHref}
        /></Disclosure>
      )}
    </>
  );
}
