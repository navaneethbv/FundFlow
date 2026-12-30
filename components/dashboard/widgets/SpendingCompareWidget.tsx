"use client";

import { useState } from "react";
import CumulativeCompareChart from "@/components/charts/CumulativeCompareChart";
import WidgetShell from "@/components/dashboard/widgets/WidgetShell";
import ButtonLink from "@/components/ui/ButtonLink";
import { formatCurrency } from "@/lib/format";
import type { CumulativeSpendDay } from "@/lib/dashboard";

function axisFormatter(currency: string) {
  const formatter = new Intl.NumberFormat("en-US", {
    ...(/^[A-Z]{3}$/.test(currency) ? { style: "currency", currency } : {}),
    notation: "compact", minimumFractionDigits: 0, maximumFractionDigits: 1,
  });
  return (value: number) => formatter.format(value);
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
  days: fallbackDays,
  byCurrency = [],
  monthLabel,
  previousMonthLabel,
  currency: defaultCurrency = "USD",
  error = null,
}: Readonly<{
  days: CumulativeSpendDay[];
  byCurrency?: { currency: string; days: CumulativeSpendDay[] }[];
  monthLabel: string;
  previousMonthLabel: string;
  currency?: string;
  error?: string | null;
}>) {
  const [selected, setSelected] = useState(defaultCurrency);
  const series = byCurrency.find(item => item.currency === selected) ?? byCurrency.at(0);
  const currency = series?.currency ?? defaultCurrency;
  const days = series?.days ?? fallbackDays;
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
        <div className="flex flex-wrap items-center gap-2">
          {byCurrency.length > 1 && (
            <select aria-label="Spending currency" value={currency}
              onChange={event => { setSelected(event.target.value); }}
              className="min-h-11 rounded-field border border-panel-border bg-panel px-2 text-sm pointer-fine:min-h-9">
              {byCurrency.map(item => <option key={item.currency}>{item.currency}</option>)}
            </select>
          )}
          <ButtonLink href={`/cash-flow?currency=${encodeURIComponent(currency)}`} variant="ghost" size="sm">View cash flow</ButtonLink>
        </div>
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
