import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import InvestmentIncomePanel from "@/components/investments/InvestmentIncomePanel";
import { buildInvestmentIncome } from "@/lib/investment-income";
import type { InvestmentTransactionRow } from "@/lib/investments";

const row = (over: Partial<InvestmentTransactionRow>): InvestmentTransactionRow => ({
  date: "2026-10-05", amount: -10, txnType: "cash", txnSubtype: "dividend", currency: "USD",
  securityId: "s1", securityName: "Index Fund", ticker: "IDX", ...over,
});

describe("investment income", () => {
  it("covers twelve calendar months and nets reversals", () => {
    const income = buildInvestmentIncome([
      row({ amount: -10.1 }), row({ amount: -20.2 }), row({ amount: 5.1 }),
      row({ date: "2025-11-01", txnSubtype: "interest", securityId: null, securityName: null, ticker: null, amount: -4 }),
      row({ date: "2025-10-31", amount: -999 }),
      row({ date: "2026-10-20", amount: -999 }),
    ], "2026-10-10");
    expect(income.months).toHaveLength(12);
    expect(income.months[0]).toEqual({ month: "2025-11", dividends: 0, interest: 4, total: 4 });
    expect(income.months.at(-1)).toEqual({ month: "2026-10", dividends: 25.2, interest: 0, total: 25.2 });
    expect(income).toMatchObject({ dividends: 25.2, interest: 4, total: 29.2 });
    expect(income.sources.map((s) => [s.name, s.total])).toEqual([["Index Fund", 25.2], ["Cash and other interest", 4]]);
  });

  it("ignores deposits, sales and margin interest, and counts other currencies as skipped", () => {
    const income = buildInvestmentIncome([
      row({ txnSubtype: "deposit" }), row({ txnType: "sell", txnSubtype: "sell" }),
      row({ txnType: "fee", txnSubtype: "interest", amount: 12 }),
      row({ currency: "EUR" }), row({ currency: null }),
    ], "2026-10-10");
    expect(income).toMatchObject({ total: 0, sources: [], skippedCurrency: 2 });
  });

  it("keeps two securities with the same name apart", () => {
    const income = buildInvestmentIncome([row({}), row({ securityId: "s2" })], "2026-10-10");
    expect(income.sources).toHaveLength(2);
  });

  it("renders totals, months and the empty state", () => {
    const html = renderToStaticMarkup(createElement(InvestmentIncomePanel, { income: buildInvestmentIncome([row({ amount: -42 }), row({ currency: "EUR" })], "2026-10-10") }));
    expect(html).toContain("$42.00");
    expect(html).toContain("1 payment not in US dollars");
    expect(renderToStaticMarkup(createElement(InvestmentIncomePanel, { income: buildInvestmentIncome([], "2026-10-10") })))
      .toContain("No dividends or interest recorded");
  });
});
