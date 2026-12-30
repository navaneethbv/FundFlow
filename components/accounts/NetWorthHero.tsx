"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import Panel from "@/components/ui/Panel";
import { linePath } from "@/lib/chart-utils";
import { formatCurrency } from "@/lib/format";
import { formatDate } from "@/lib/format-date";
import type { AccountsPageData, CurrencyTotal } from "@/lib/accounts-page";

type Summary = AccountsPageData["summary"];

function totalFor(totals: CurrencyTotal[], currency: string): number {
  return totals.find((entry) => entry.currency === currency)?.amount ?? 0;
}

type Series = Summary["netWorthSeries"];

export function historyWindow(series: Series, days: number): Series {
  const dates = Object.values(series).flat().map(point => point.date).sort((a, b) => a.localeCompare(b));
  const last = dates.at(-1);
  if (!last || !days) return series;
  const start = Date.parse(last) - (days - 1) * 86_400_000;
  return Object.fromEntries(Object.entries(series).map(([currency, points]) =>
    [currency, points.filter(point => Date.parse(point.date) >= start)]
  ).filter(([, points]) => points?.length));
}

function HistoryChart({ summary }: Readonly<{ summary: Summary }>) {
  const W = 720;
  const H = 130;
  const PAD = 20;
  const allPoints = Object.values(summary.netWorthSeries).flat();
  if (Object.keys(summary.netWorthSeries).length > 7)
    return (
      <p className="text-sm text-muted">
        Use the daily balance table for all currencies. Different currencies are
        never combined into one series.
      </p>
    );
  if (allPoints.length < 2) {
    return (
      <p className="py-3 text-sm text-muted">
        More daily snapshots are needed before a trend can be drawn.
      </p>
    );
  }
  const allValues = allPoints.map((point) => point.value);
  const min = Math.min(...allValues);
  const max = Math.max(...allValues);
  const range = max - min || 1;
  const dates = allPoints.map(point => point.date).sort((a, b) => a.localeCompare(b));
  const firstDate = dates[0];
  const lastDate = dates.at(-1);
  if (!firstDate || !lastDate) return null;
  const origin = Date.parse(firstDate);
  const span = Date.parse(lastDate) - origin;

  return (
    <div className="space-y-1.5">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full max-h-36"
        role="img"
        aria-label="Daily net worth by currency"
      >
        <line
          x1={PAD}
          x2={W - PAD}
          y1={H - PAD}
          y2={H - PAD}
          stroke="var(--viz-grid)"
        />
        {Object.entries(summary.netWorthSeries).map(
          ([currency, series], seriesIndex) => {
            const points = series.map(point => ({
              date: point.date,
              estimated: point.estimated,
              x:
                PAD +
                (span === 0
                  ? (W - PAD * 2) / 2
                  : ((Date.parse(point.date) - origin) / span) * (W - PAD * 2)),
              y: PAD + (1 - (point.value - min) / range) * (H - PAD * 2),
            }));
            return (
              <g key={currency}>
                {!series.some((point) => point.estimated) && (
                  <path
                    d={linePath(points)}
                    fill="none"
                    stroke={`var(--viz-${seriesIndex + 1})`}
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <title>{currency}</title>
                  </path>
                )}
                {series.some((point) => point.estimated) &&
                  points.slice(1).map((point, index) => (
                    <path
                      key={series[index + 1]!.date}
                      d={linePath([points[index]!, point])}
                      fill="none"
                      stroke={`var(--viz-${seriesIndex + 1})`}
                      strokeWidth={2.5}
                      strokeDasharray={
                        series[index]!.estimated || series[index + 1]!.estimated
                          ? "5 4"
                          : undefined
                      }
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <title>{`${currency}: ${series[index + 1]!.date}${series[index + 1]!.estimated ? " (includes estimates)" : ""}`}</title>
                    </path>
                  ))}
                {points.map(point =>
                  point.estimated || series.length === 1 ? (
                    <circle
                      key={point.date}
                      cx={point.x}
                      cy={point.y}
                      r={4}
                      fill="var(--panel)"
                      stroke={`var(--viz-${seriesIndex + 1})`}
                      strokeWidth={2}
                    >
                      <title>{`${point.estimated ? "Estimate" : currency}: ${point.date}`}</title>
                    </circle>
                  ) : null,
                )}
              </g>
            );
          },
        )}
      </svg>
      {firstDate && lastDate && (
        <div className="flex justify-between px-1 text-xs text-muted tabular-nums">
          <span>{formatDate(firstDate)}</span>
          <span>{formatDate(lastDate)}</span>
        </div>
      )}
    </div>
  );
}

const RANGE_DAYS = [7, 30, 90, 365];

/**
 * The page loads a bounded number of days, so a range inside that window only
 * filters, while a longer one has to load a new page to have anything to show.
 */
function RangeSelect({ days, loadedDays, onDaysChange, onLoadRange, pending = false }: Readonly<{
  days: number;
  loadedDays: number;
  onDaysChange: (days: number) => void;
  onLoadRange?: (days: number) => void;
  pending?: boolean;
}>) {
  return (
    <select aria-label="Net worth history range" aria-busy={pending} disabled={pending} value={days}
      onChange={event => {
        const next = Number(event.target.value);
        if (next > loadedDays && onLoadRange) onLoadRange(next);
        else onDaysChange(next);
      }}
      className="min-h-11 rounded-field border border-panel-border bg-panel px-3 text-sm pointer-fine:min-h-9">
      {RANGE_DAYS.filter(option => option <= loadedDays || onLoadRange).map(option => (
        <option key={option} value={option}>Last {option} days</option>
      ))}
    </select>
  );
}

function LoadingRangeSelect({ rangeHrefs, ...props }: Readonly<{
  days: number;
  loadedDays: number;
  onDaysChange: (days: number) => void;
  rangeHrefs: Record<number, string>;
}>) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <RangeSelect {...props} pending={pending} onLoadRange={next => {
      const href = new Map(Object.entries(rangeHrefs)).get(String(next));
      if (href) startTransition(() => { router.push(href, { scroll: false }); });
    }} />
  );
}

/**
 * The headline net-worth figure + trend chart, promoted out of the
 * "Balance sheet" card into its own hero above the fold — Monarch's own
 * Accounts page leads with this number, not with a card grid. Picks the
 * first currency as the primary headline; multi-currency users still get
 * every currency's own figure in the "Balance sheet" panel below (this
 * hero never combines currencies, honoring the same invariant that panel
 * already enforces).
 */
export default function NetWorthHero({
  summary,
  historyStartsOn,
  loadedDays = 365,
  rangeHrefs,
}: Readonly<{
  summary: Summary;
  historyStartsOn: string | null;
  /** Days of history the server loaded for `summary`. */
  loadedDays?: number;
  /** Page URLs that load each longer range, keyed by days. */
  rangeHrefs?: Record<number, string>;
}>) {
  const [days, setDays] = useState(loadedDays);
  const primaryCurrency = summary.currencies[0];
  if (!primaryCurrency) return null;

  const netWorth = totalFor(summary.netWorth, primaryCurrency);
  const monthChange = summary.netWorthMonthChange[primaryCurrency];

  const series = historyWindow(summary.netWorthSeries, days);
  const hasNotes = Object.values(series).some(points => points.some(point => point.labels?.length));

  return (
    <Panel eyebrow="Net worth" action={
      rangeHrefs
        ? <LoadingRangeSelect days={days} loadedDays={loadedDays} onDaysChange={setDays} rangeHrefs={rangeHrefs} />
        : <RangeSelect days={days} loadedDays={loadedDays} onDaysChange={setDays} />
    }>
      <p data-money className="metric-value text-4xl">
        {formatCurrency(netWorth, primaryCurrency)}
      </p>
      {monthChange && (
        <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2 text-sm font-semibold">
          <span
            data-money
            className={
              monthChange.amount >= 0
                ? "text-[var(--viz-pos)]"
                : "text-[var(--viz-neg)]"
            }
          >
            {monthChange.amount >= 0 ? "↑" : "↓"}{" "}
            {formatCurrency(Math.abs(monthChange.amount), primaryCurrency)}
          </span>{" "}
          <span className="text-muted">1 month change</span>
        </p>
      )}
      <div className="mt-5">
        <HistoryChart summary={{ ...summary, netWorthSeries: series }} />
        {hasNotes && (
          <p className="mt-2 text-sm text-muted">
            Dashed segments and hollow points include estimates or stale carried
            values. Open the daily balance table for sources and stale dates.
          </p>
        )}
      </div>
      <details className="mt-3">
        <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold focus-visible:outline-2">
          View daily balance table
        </summary>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-panel-border text-muted tabular-nums">
                <th className="px-2 py-2 font-semibold">Date</th>
                <th className="px-2 py-2 font-semibold">Currency</th>
                <th className="px-2 py-2 text-right font-semibold">
                  Net worth
                </th>
                {hasNotes && (
                  <th className="px-2 py-2 font-semibold">History notes</th>
                )}
              </tr>
            </thead>
            <tbody>
              {Object.entries(series).flatMap(
                ([currency, series]) =>
                  series.map((point) => (
                    <tr
                      key={`${currency}-${point.date}`}
                      className="border-b border-panel-border/70"
                    >
                      <td className="px-2 py-2 tabular-nums">
                        {formatDate(point.date)}
                      </td>
                      <td className="px-2 py-2 tabular-nums">{currency}</td>
                      <td
                        data-money
                        className="px-2 py-2 text-right tabular-nums"
                      >
                        {formatCurrency(point.value, currency)}
                      </td>
                      {hasNotes && (
                        <td className="px-2 py-2">
                          {point.labels?.join("; ") ?? ""}
                        </td>
                      )}
                    </tr>
                  )),
              )}
            </tbody>
          </table>
        </div>
      </details>
      {historyStartsOn && (
        <p className="mt-4 text-xs text-muted">
          Daily balance history starts on {formatDate(historyStartsOn)}. Earlier
          history is unavailable.
        </p>
      )}
    </Panel>
  );
}
