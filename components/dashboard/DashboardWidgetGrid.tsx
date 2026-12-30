import type { ComponentProps } from "react";
import YearInMoneyWidget from "@/components/dashboard/widgets/YearInMoneyWidget";
import BudgetWidget from "@/components/dashboard/widgets/BudgetWidget";
import GoalsWidget from "@/components/dashboard/widgets/GoalsWidget";
import InvestmentsWidget from "@/components/dashboard/widgets/InvestmentsWidget";
import NetWorthWidget from "@/components/dashboard/widgets/NetWorthWidget";
import RecurringWidget, {
  type UpcomingRecurringItem,
} from "@/components/dashboard/widgets/RecurringWidget";
import SpendingCompareWidget from "@/components/dashboard/widgets/SpendingCompareWidget";
import TransactionsWidget from "@/components/dashboard/widgets/TransactionsWidget";
import RecentActivity from "@/components/dashboard/RecentActivity";
import {
  visibleWidgets,
  getWidgetSize,
  WIDGET_DEFINITIONS,
  type DashboardWidgetPrefs,
  type WidgetKey,
} from "@/lib/dashboard-widgets";
import type { CumulativeSpendDay } from "@/lib/dashboard";
import type { GoalSummaryItem } from "@/lib/goal-summary";
import type { DashboardBudgetGroup } from "@/lib/dashboard-budget-groups";
import type { DashboardInvestmentSummary } from "@/lib/dashboard-widgets-data";

/**
 * The customizable widget grid (Phase 8).
 *
 * Every widget is a thin server component over data the page already loaded,
 * so the grid adds no queries of its own beyond the cumulative-spend window.
 * Widgets render in Monarch's equal two-column split (left:
 * Budget/Net worth/Goals; right: Spending/Transactions/Recurring/
 * Investments — see `WidgetDefinition.column`); the user's saved `order`
 * still controls arrangement within whichever column a widget belongs to.
 * Size presets change card density without changing the data contract or
 * allowing a widget to disappear below the fold.
 */

export interface DashboardWidgetGridData {
  budgetEnvelopes?: import("@/lib/planning").BudgetEnvelope[];
  budgetGroups: DashboardBudgetGroup[];
  netWorthHistory: { month: string; netWorth: number }[];
  recurringStatuses: UpcomingRecurringItem[];
  investments: DashboardInvestmentSummary | null;
}

export default function DashboardWidgetGrid({
  prefs,
  advancedLayout = false,
  data,
  goals,
  cumulativeSpend,
  spendByCurrency,
  monthLabel,
  previousMonthLabel,
  recentTransactions,
  accountNames,
  viewerId,
  month,
  today,
  currency = "USD",
}: Readonly<{
  prefs: DashboardWidgetPrefs;
  advancedLayout?: boolean;
  data: DashboardWidgetGridData;
  goals: GoalSummaryItem[];
  cumulativeSpend: CumulativeSpendDay[];
  spendByCurrency?: { currency: string; days: CumulativeSpendDay[] }[];
  monthLabel: string;
  previousMonthLabel: string;
  recentTransactions: ComponentProps<typeof RecentActivity>["transactions"];
  accountNames: Map<string, string>;
  viewerId?: string;
  month?: string;
  today: string;
  currency?: string;
}>) {
  const keys = visibleWidgets(prefs);

  if (keys.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted">
        Every widget is hidden. Use Customize to bring some back.
      </p>
    );
  }

  const render = (key: WidgetKey) => {
    switch (key) {
      case "yearInMoney":
        return <YearInMoneyWidget today={today} />;
      case "budget":
        return (
          <BudgetWidget
            groups={data.budgetGroups}
            envelopes={data.budgetEnvelopes}
            currency={currency}
            month={month}
            today={today}
          />
        );
      case "spendingCompare":
        return (
          <SpendingCompareWidget
            days={cumulativeSpend}
            byCurrency={spendByCurrency}
            monthLabel={monthLabel}
            previousMonthLabel={previousMonthLabel}
            currency={currency}
          />
        );
      case "netWorth":
        return (
          <NetWorthWidget history={data.netWorthHistory} currency={currency} />
        );
      case "transactions":
        return (
          <TransactionsWidget
            transactions={recentTransactions}
            accountNames={accountNames}
            viewerId={viewerId}
          />
        );
      case "recurring":
        return (
          <RecurringWidget
            items={data.recurringStatuses}
            today={today}
            currency={currency}
          />
        );
      case "goals":
        return <GoalsWidget goals={goals} />;
      case "investments":
        return <InvestmentsWidget currency={currency} summary={data.investments} />;
    }
  };

  const left = keys.filter((key) => WIDGET_DEFINITIONS[key].column === "left");
  const right = keys.filter((key) => WIDGET_DEFINITIONS[key].column === "right");

  const column = (side: WidgetKey[], name: string) => (
    <div data-dashboard-column={name} className="min-w-0 space-y-4">
      {side.map((key) => (
        // min-w-0: a grid item defaults to min-width:auto, so a widget with a
        // wide child (table, chart, long merchant name) stretches its track
        // instead of scrolling inside itself, and takes the whole page into
        // horizontal overflow on a phone.
        <div
          key={key}
          data-dashboard-widget-size={advancedLayout ? getWidgetSize(prefs, key) : "standard"}
          className="min-w-0"
        >
          {render(key)}
        </div>
      ))}
    </div>
  );

  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      {column(left, "left")}
      {column(right, "right")}
    </div>
  );
}
