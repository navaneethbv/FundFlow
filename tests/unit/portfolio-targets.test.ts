import { describe, expect, it } from "vitest";
import { buildRebalancePlan, readAllocationTargets, validateAllocationTargets, type AllocationTargets } from "@/lib/portfolio-targets";

const targets = (weights: Partial<AllocationTargets["weights"]>, band = 5): AllocationTargets => ({
  band, weights: { Stocks: 0, Funds: 0, Bonds: 0, Cash: 0, Crypto: 0, Other: 0, ...weights },
});
const trades = (plan: ReturnType<typeof buildRebalancePlan>) =>
  Object.fromEntries(plan.rows.map((row) => [row.label, row.trade]));

describe("allocation targets", () => {
  it("accepts only targets that add up to 100%", () => {
    expect(validateAllocationTargets(targets({ Funds: 33.3, Bonds: 33.3, Cash: 33.4 })).ok).toBe(true);
    expect(validateAllocationTargets(targets({ Funds: 60 }))).toEqual({
      ok: false, error: "Targets add up to 60%. They must add up to 100%.",
    });
    expect(validateAllocationTargets({ band: 5, weights: { Funds: Number.NaN } }).ok).toBe(false);
    expect(validateAllocationTargets({ band: 5, weights: { Funds: 110, Bonds: -10 } }).ok).toBe(false);
    expect(validateAllocationTargets(targets({ Funds: 100 }, 80)).ok).toBe(false);
    expect(validateAllocationTargets(null).ok).toBe(false);
  });

  it("treats malformed stored preferences as not set", () => {
    const stored = targets({ Funds: 100 });
    expect(readAllocationTargets({ sidebarCollapsed: true, allocationTargets: stored })).toEqual(stored);
    for (const raw of [null, "x", {}, { allocationTargets: { band: 5 } }]) expect(readAllocationTargets(raw)).toBeNull();
  });

  it("measures drift and flags only classes past the band", () => {
    const plan = buildRebalancePlan({
      subtotals: [{ label: "Funds", subtotal: 700 }, { label: "Bonds", subtotal: 260 }, { label: "Cash", subtotal: 40 }],
      targets: targets({ Funds: 60, Bonds: 35, Cash: 5 }, 9), newCash: 0, allowSelling: true,
    });
    expect(plan.rows.map((r) => [r.label, r.driftPct, r.outsideBand])).toEqual([
      ["Funds", 10, true], ["Bonds", -9, false], ["Cash", -1, false],
    ]);
    expect(trades(plan)).toEqual({ Funds: -100, Bonds: 90, Cash: 10 });
    expect(plan.rows.map((r) => r.afterPct)).toEqual([60, 35, 5]);
  });

  it("places new money without selling, to the cent", () => {
    const plan = buildRebalancePlan({
      subtotals: [{ label: "Stocks", subtotal: 900 }, { label: "Bonds", subtotal: 50 }, { label: "Cash", subtotal: 50 }],
      targets: targets({ Stocks: 40, Bonds: 30, Cash: 30 }), newCash: 100.01, allowSelling: false,
    });
    const amounts = plan.rows.map((row) => row.trade);
    expect(amounts.every((amount) => amount >= 0)).toBe(true);
    expect(Math.round(amounts.reduce((sum, amount) => sum + amount, 0) * 100)).toBe(10_001);
    expect(trades(plan).Stocks).toBe(0);
  });

  it("invests everything exactly on target from an empty portfolio", () => {
    const plan = buildRebalancePlan({ subtotals: [], targets: targets({ Funds: 33.3, Bonds: 33.3, Cash: 33.4 }), newCash: 100, allowSelling: false });
    expect(trades(plan)).toEqual({ Funds: 33.3, Bonds: 33.3, Cash: 33.4 });
    expect(plan.rows.some((row) => row.outsideBand)).toBe(false);
  });

  it("leaves unclassified holdings out of the weights and reports them", () => {
    const plan = buildRebalancePlan({
      subtotals: [{ label: "Funds", subtotal: 100 }, { label: "Unclassified", subtotal: 900 }],
      targets: targets({ Funds: 100 }), newCash: 0, allowSelling: true,
    });
    expect(plan).toMatchObject({ total: 100, unclassified: 900 });
    expect(plan.rows).toMatchObject([{ label: "Funds", currentPct: 100, trade: 0 }]);
  });
});
