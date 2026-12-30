import Panel from "@/components/ui/Panel";
import { formatCurrency, formatMonth } from "@/lib/format";
import type { InvestmentIncome } from "@/lib/investment-income";

const TOP_SOURCES = 5;

/** Dividends and interest received over the trailing twelve months. */
export default function InvestmentIncomePanel({ income }: Readonly<{ income: InvestmentIncome }>) {
  const largest = Math.max(0, ...income.months.map((month) => month.total));
  const sources = income.sources.slice(0, TOP_SOURCES);
  const hidden = income.sources.length - sources.length;

  return (
    <Panel title="Dividends and interest" padding="lg">
      {income.total === 0 && income.sources.length === 0 ? (
        <p className="text-sm text-muted">No dividends or interest recorded in the last 12 months.</p>
      ) : (
        <div className="space-y-5">
          <div>
            <p data-money className="metric-value text-2xl">{formatCurrency(income.total)}</p>
            <p className="mt-1 text-sm text-muted">
              Last 12 months: <span data-money>{formatCurrency(income.dividends)}</span> dividends,{" "}
              <span data-money>{formatCurrency(income.interest)}</span> interest
            </p>
          </div>
          <table className="w-full text-sm">
            <caption className="sr-only">Investment income by month</caption>
            <thead className="sr-only">
              <tr><th scope="col">Month</th><th scope="col">Share of the largest month</th><th scope="col">Income</th></tr>
            </thead>
            <tbody>
              {income.months.map((month) => (
                <tr key={month.month}>
                  <th scope="row" className="w-20 py-1 pr-3 text-left text-xs font-normal whitespace-nowrap text-muted">{formatMonth(month.month)}</th>
                  <td className="w-full py-1">
                    <div aria-hidden="true" className="h-2 rounded-r-full" style={{
                      width: `${largest > 0 ? (Math.max(0, month.total) / largest) * 100 : 0}%`,
                      background: "var(--viz-1)",
                    }} />
                  </td>
                  <td data-money className="py-1 pl-3 text-right text-xs tabular-nums">{formatCurrency(month.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div>
            <h3 className="text-sm font-semibold">Largest sources</h3>
            <ul className="mt-2 space-y-2 text-sm">
              {sources.map((source) => (
                <li key={source.key} className="flex justify-between gap-3">
                  <span className="min-w-0 truncate">{source.name}{source.ticker && <span className="ml-1 text-muted">{source.ticker}</span>}</span>
                  <span data-money className="shrink-0 tabular-nums">{formatCurrency(source.total)}</span>
                </li>
              ))}
            </ul>
            {hidden > 0 && <p className="mt-2 text-xs text-muted">And {hidden} more.</p>}
          </div>
        </div>
      )}
      {income.skippedCurrency > 0 && (
        <p className="mt-4 text-xs text-muted">
          {income.skippedCurrency} {income.skippedCurrency === 1 ? "payment" : "payments"} not in US dollars, or with no stated currency, left out.
        </p>
      )}
    </Panel>
  );
}
