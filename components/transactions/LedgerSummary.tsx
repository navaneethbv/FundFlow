import Money from "@/components/ui/Money";
import Panel from "@/components/ui/Panel";
import ButtonLink from "@/components/ui/ButtonLink";
import { formatDate } from "@/lib/format-date";
import type { LedgerProjectedRow } from "@/lib/ledger-projection";

/** Describe transaction sizes, including pending rows and transfers. Never mix currencies. */
function PageAmounts({ rows }: Readonly<{ rows: LedgerProjectedRow[] }>) {
  const groups = new Map<string, number[]>();
  for (const row of rows) {
    const currency = row.iso_currency_code;
    if (!currency || !/^[A-Z]{3}$/.test(currency) || !Number.isFinite(row.amount)) continue;
    const amounts = groups.get(currency) ?? [];
    amounts.push(Math.abs(row.amount));
    groups.set(currency, amounts);
  }
  if (groups.size === 0) return null;

  return (
    <div className="mt-4 space-y-4 border-t border-panel-border pt-4">
      <p className="text-xs text-muted">Absolute amounts on this page, including transfers and pending entries. Rows without a currency are omitted.</p>
      {[...groups.entries()].map(([currency, amounts]) => (
        <AmountStats key={currency} currency={currency} amounts={amounts} />
      ))}
    </div>
  );
}

function AmountStats({ currency, amounts }: Readonly<{ currency: string; amounts: number[] }>) {
  const sorted = [...amounts].sort((a, b) => a - b);
  const count = sorted.length;
  const lower = sorted.at(Math.floor((count - 1) / 2));
  const upper = sorted.at(Math.floor(count / 2));
  const largest = sorted.at(-1);
  if (lower === undefined || upper === undefined || largest === undefined) return null;
  const median = (lower + upper) / 2;
  const metrics = [
    ["Largest transaction", largest],
    ["Average transaction", sorted.reduce((sum, amount) => sum + amount, 0) / count],
    ["Median transaction", median],
  ] as const;
  return (
    <section aria-label={`${currency} amounts`}>
      <h3 className="mb-2 text-sm font-semibold">{currency} · {count} {count === 1 ? "entry" : "entries"}</h3>
      <dl className="space-y-2 text-sm">
        {metrics.map(([label, amount]) => (
          <div key={label} className="flex flex-wrap justify-between gap-1">
            <dt className="text-muted">{label}</dt>
            <dd className="break-all tabular-nums"><Money amount={amount} currency={currency} /></dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Page scope is explicit: a paginated ledger is not an all-time financial report. */
export default function LedgerSummary({ rows, total, page }: Readonly<{
  rows: LedgerProjectedRow[]; total: number; page: number;
}>) {
  const dates = rows.map(row => row.date).sort((a, b) => a.localeCompare(b));
  const currencies = [...new Set(rows.map(row => row.iso_currency_code ?? "Unknown"))].sort((a, b) => a.localeCompare(b));
  const lastDate = dates.at(-1);
  const entries = [
    ["Matching transactions", total.toLocaleString()],
    ["On this page", String(rows.length)],
    ["Pending on this page", String(rows.filter(row => row.pending).length)],
    ["First date on this page", dates[0] ? formatDate(dates[0]) : "—"],
    ["Last date on this page", lastDate ? formatDate(lastDate) : "—"],
    ["Currencies on this page", currencies.join(", ") || "—"],
  ];
  return <aside aria-label="Transaction summary" className="min-w-0 xl:sticky xl:top-20">
    <Panel title="Summary">
      <p className="mb-4 text-sm text-muted">Page {page} of the current search. Financial totals are available in Reports.</p>
      <dl className="space-y-4">{entries.map(([label, value]) => <div key={label} className="flex justify-between gap-4">
        <dt className="text-sm text-muted">{label}</dt><dd className="text-right text-base tabular-nums">{value}</dd>
      </div>)}</dl>
      <PageAmounts rows={rows} />
      <div className="mt-5 text-center"><ButtonLink href="/reports" variant="ghost" size="sm">View reports</ButtonLink></div>
    </Panel>
  </aside>;
}
