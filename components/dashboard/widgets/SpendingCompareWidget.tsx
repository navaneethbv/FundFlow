import CumulativeCompareChart from "@/components/charts/CumulativeCompareChart";
import WidgetShell from "@/components/dashboard/widgets/WidgetShell";
import ButtonLink from "@/components/ui/ButtonLink";
import { formatCurrency } from "@/lib/format";
import type { CumulativeSpendDay } from "@/lib/dashboard";

function axisFormatter(currency: string) {
  if (!/^[A-Z]{3}$/.test(currency)) return new Intl.NumberFormat("en-US", { notation: "compact" }).format;
  return new Intl.NumberFormat("en-US", {
    style: "currency", currency, notation: "compact", maximumFractionDigits: 1,
  }).format;
}

function comparison(days: CumulativeSpendDay[], currency: string, previous: string) {
  for (const row of [...days].reverse()) {
    if (row.thisMonth === null || row.lastMonth === null) continue;
    const difference = Math.round(row.thisMonth * 100) - Math.round(row.lastMonth * 100);
    if (!difference) return `Same as ${previous} through day ${row.day}`;
    const amount = formatCurrency(Math.abs(difference) / 100, currency);
    return `${amount} ${difference > 0 ? "more" : "less"} than ${previous} through day ${row.day}`;
  }
  return null;
}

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
      value={runningTotal !== null ? `${formatCurrency(runningTotal, currency)} in ${monthLabel}` : undefined}
      error={error}
      empty={hasSpend ? null : "No spending recorded in either month yet."}
      action={
        <ButtonLink href="/cash-flow" variant="ghost" size="sm">View cash flow</ButtonLink>
      }
    >
      <p data-money className="mb-2 text-sm text-muted">{comparison(days, currency, previousMonthLabel)}</p>
      <CumulativeCompareChart
        valueFormatter={axisFormatter(currency)}
        tableFormatter={amount => formatCurrency(amount, currency)}
        days={days}
        monthLabel={monthLabel}
        previousMonthLabel={previousMonthLabel}
      />
    </WidgetShell>
  );
}
