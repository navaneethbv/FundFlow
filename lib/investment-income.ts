/**
 * Dividends and interest actually paid into investment accounts. Pure, like
 * lib/investments.ts.
 */
import { addMonths } from "@/lib/date-utils";
import type { InvestmentTransactionRow } from "@/lib/investments";

const DIVIDEND_SUBTYPES = new Set(["dividend", "qualified dividend", "non-qualified dividend"]);
const INTEREST_SUBTYPES = new Set(["interest"]);
const MONTHS = 12;

export interface InvestmentIncome {
  /** Trailing twelve months, oldest first, including months with no income. */
  months: { month: string; dividends: number; interest: number; total: number }[];
  sources: { key: string; name: string; ticker: string | null; total: number }[];
  dividends: number;
  interest: number;
  total: number;
  /** Payments left out because their currency is not US dollars, or unknown. */
  skippedCurrency: number;
}

const toCents = (value: number) => Math.round(value * 100);

export function buildInvestmentIncome(
  transactions: InvestmentTransactionRow[],
  today: string,
): InvestmentIncome {
  const thisMonth = `${today.slice(0, 7)}-01`;
  const months = new Map(
    Array.from({ length: MONTHS }, (_, index) => [
      addMonths(thisMonth, index - MONTHS + 1).slice(0, 7),
      { dividends: 0, interest: 0 },
    ]),
  );
  const sources = new Map<string, { name: string; ticker: string | null; cents: number }>();
  let skippedCurrency = 0;

  for (const row of transactions) {
    const bucket = months.get(row.date.slice(0, 7));
    const subtype = row.txnSubtype?.toLowerCase() ?? "";
    const isDividend = DIVIDEND_SUBTYPES.has(subtype);
    if (!bucket || row.date > today || (!isDividend && !INTEREST_SUBTYPES.has(subtype))) continue;
    // Interest also exists as a fee (margin interest charged), which is not income.
    if (row.txnType === "fee") continue;
    if (row.currency !== "USD") {
      skippedCurrency += 1;
      continue;
    }
    // Plaid sign: a payment received is negative. A reversal is positive and nets out.
    const amount = -toCents(row.amount);
    bucket[isDividend ? "dividends" : "interest"] += amount;
    const key = row.securityId ?? "none";
    const source = sources.get(key) ?? {
      name: row.securityName ?? "Cash and other interest",
      ticker: row.ticker ?? null,
      cents: 0,
    };
    source.cents += amount;
    sources.set(key, source);
  }

  const rows = [...months].map(([month, value]) => ({ month, ...value }));
  const dividends = rows.reduce((sum, row) => sum + row.dividends, 0);
  const interest = rows.reduce((sum, row) => sum + row.interest, 0);
  return {
    months: rows.map((row) => ({
      month: row.month,
      dividends: row.dividends / 100,
      interest: row.interest / 100,
      total: (row.dividends + row.interest) / 100,
    })),
    sources: [...sources]
      .filter(([, source]) => source.cents !== 0)
      .sort((a, b) => b[1].cents - a[1].cents || a[1].name.localeCompare(b[1].name))
      .map(([key, source]) => ({
        key,
        name: source.name,
        ticker: source.ticker,
        total: source.cents / 100,
      })),
    dividends: dividends / 100,
    interest: interest / 100,
    total: (dividends + interest) / 100,
    skippedCurrency,
  };
}
