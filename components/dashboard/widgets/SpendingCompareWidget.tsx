import CumulativeCompareChart from "@/components/charts/CumulativeCompareChart";
import WidgetShell from "@/components/dashboard/widgets/WidgetShell";
import ButtonLink from "@/components/ui/ButtonLink";
import { formatCurrency } from "@/lib/format";
import type { CumulativeSpendDay } from "@/lib/dashboard";

export default function SpendingCompareWidget({
  days,
  monthLabel,
  previousMonthLabel,
  currency = "USD",
  error = null,
}: Readonly<{
  days: CumulativeSpendDay[];
  monthLabel: string;
  previousMonthLabel: string;
  currency?: string;
  error?: string | null;
}>) {
  const hasSpend = days.some(
    (row) => (row.thisMonth ?? 0) > 0 || (row.lastMonth ?? 0) > 0,
  );
  const runningTotal = [...days].reverse().find((row) => row.thisMonth !== null)?.thisMonth ?? null;

  return (
    <WidgetShell
      title="Spending" href="/cash-flow"
      value={runningTotal !== null ? `${formatCurrency(runningTotal, currency)} this month` : undefined}
      error={error}
      empty={hasSpend ? null : "No spending recorded in either month yet."}
      action={
        <ButtonLink href="/cash-flow" variant="ghost" size="sm">View cash flow</ButtonLink>
      }
    >
      <CumulativeCompareChart
        days={days}
        monthLabel={monthLabel}
        previousMonthLabel={previousMonthLabel}
      />
    </WidgetShell>
  );
}
