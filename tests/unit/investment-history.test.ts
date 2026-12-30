import { describe, expect, it } from "vitest";
import { computeTimeWeightedReturn } from "@/lib/investment-performance";
import {
  buildInvestmentsPage,
  portfolioExternalFlows,
  type HoldingJoinRow,
  type HoldingSnapshotRow,
  type InvestmentTransactionRow,
} from "@/lib/investments";

function holding(id: string, accountId: string, isActive = true): HoldingJoinRow {
  return {
    id, accountId, manualAccountId: null, accountName: accountId, securityName: id, ticker: null,
    securityType: "etf", quantity: 1, price: 1, value: 1, source: "plaid", isActive,
  };
}
const snap = (holdingId: string, day: number, value: number): HoldingSnapshotRow => ({
  holdingId, snapshotDate: `2026-07-0${day}`, quantity: 1, price: value, value,
});
const returnsFor = (h: HoldingJoinRow[], s: HoldingSnapshotRow[], t: InvestmentTransactionRow[] = []) =>
  computeTimeWeightedReturn({
    valuations: buildInvestmentsPage(h, s).balanceHistory,
    externalFlows: portfolioExternalFlows(h, s, t),
  }).map((point) => point.pct);

describe("investment history across accounts that sync separately", () => {
  it("carries an account through missed syncs, including the newest day", () => {
    const holdings = [holding("a", "one"), holding("b", "two")];
    const snapshots = [snap("a", 1, 100), snap("b", 1, 900), snap("a", 2, 110), snap("a", 3, 121)];
    const page = buildInvestmentsPage(holdings, snapshots);
    expect(page.balanceHistory.map((p) => p.value)).toEqual([1000, 1010, 1021]);
    expect(page.dayChange).toEqual({ amount: 11, pct: 1.09 });
  });

  it("does not report a newly linked account as a gain", () => {
    const holdings = [holding("a", "one"), holding("b", "two")];
    const snapshots = [snap("a", 1, 100), snap("a", 2, 110), snap("b", 2, 900)];
    expect(buildInvestmentsPage(holdings, snapshots).dayChange).toEqual({ amount: 10, pct: 10 });
    expect(returnsFor(holdings, snapshots)).toEqual([0, 1]);
  });

  it("drops a closed account without reporting a loss", () => {
    const holdings = [holding("a", "one"), holding("b", "two", false)];
    const snapshots = [snap("a", 1, 100), snap("b", 1, 900), snap("a", 2, 100)];
    const page = buildInvestmentsPage(holdings, snapshots);
    expect(page.balanceHistory.map((p) => p.value)).toEqual([1000, 100]);
    expect(page.dayChange).toEqual({ amount: 0, pct: 0 });
    expect(returnsFor(holdings, snapshots)).toEqual([0, 0]);
  });

  it("does not carry a sold position inside an account that is still syncing", () => {
    const holdings = [holding("a", "one"), holding("sold", "one", false)];
    const snapshots = [snap("a", 1, 100), snap("sold", 1, 50), snap("a", 2, 150)];
    expect(buildInvestmentsPage(holdings, snapshots).balanceHistory.map((p) => p.value)).toEqual([150, 150]);
  });

  it("counts a recorded deposit only while its account is part of the history", () => {
    const holdings = [holding("a", "one"), holding("b", "two")];
    const snapshots = [snap("a", 1, 100), snap("a", 2, 100), snap("b", 2, 900), snap("a", 3, 200), snap("b", 3, 900)];
    const deposit = (accountId: string, day: number): InvestmentTransactionRow => ({
      accountId, date: `2026-07-0${day}`, amount: -100, txnSubtype: "deposit",
    });
    expect(portfolioExternalFlows(holdings, snapshots, [
      deposit("two", 2), // already inside account two's first value
      deposit("elsewhere", 3), // an account with no valuations
      deposit("one", 3),
    ])).toEqual([{ date: "2026-07-02", amount: 900 }, { date: "2026-07-03", amount: 100 }]);
    expect(returnsFor(holdings, snapshots, [deposit("one", 3)])).toEqual([0, 0, 0]);
  });
});
