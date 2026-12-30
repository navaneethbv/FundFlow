import { describe, expect, it } from "vitest";
import { ageOn, projectRetirement, retirementInputError, type RetirementInputs } from "@/lib/retirement";

const base: RetirementInputs = {
  currentAge: 60, retirementAge: 62, endAge: 65, currentSavings: 100, annualContribution: 50,
  annualSpending: 50, realReturnBefore: 0, realReturnAfter: 0, streams: [],
};

describe("retirement projection", () => {
  it("saves until retirement, then spends each year through the end age", () => {
    const result = projectRetirement(base);
    expect(result.points).toEqual([
      { age: 60, balance: 100 }, { age: 61, balance: 150 }, { age: 62, balance: 200 },
      { age: 63, balance: 150 }, { age: 64, balance: 100 }, { age: 65, balance: 50 }, { age: 66, balance: 0 },
    ]);
    expect(result).toMatchObject({
      balanceAtRetirement: 200, requiredAtRetirement: 200, depletionAge: null,
      earliestRetirementAge: 62, extraAnnualSavings: 0,
    });
  });

  it("reports the first uncovered age and the saving that closes the gap", () => {
    const short = { ...base, currentSavings: 40 };
    const result = projectRetirement(short);
    expect(result.depletionAge).toBe(64);
    expect(result.extraAnnualSavings).toBe(30);
    expect(result.earliestRetirementAge).toBe(63);
    expect(projectRetirement({ ...short, annualContribution: 80 }).depletionAge).toBeNull();
  });

  it("keeps the savings estimate finite for near-zero returns", () => {
    const result = projectRetirement({ ...base, currentSavings: 40, realReturnBefore: 1e-15 });
    expect(result.extraAnnualSavings).toBeCloseTo(30, 8);
  });

  it("closes the gap exactly with real returns too", () => {
    const input = { ...base, currentAge: 40, endAge: 95, realReturnBefore: 4, realReturnAfter: 2.5, annualSpending: 400 };
    const result = projectRetirement(input);
    const fixed = projectRetirement({ ...input, annualContribution: input.annualContribution + result.extraAnnualSavings! });
    expect(result.depletionAge).not.toBeNull();
    expect(fixed.depletionAge).toBeNull();
    expect(fixed.balanceAtRetirement).toBeCloseTo(fixed.requiredAtRetirement, 6);
    expect(fixed.points.at(-1)!.balance).toBeCloseTo(0, 4);
  });

  it("starts dated income at its age, and ignores it before retirement", () => {
    const streams = [{ id: "ss", name: "Social Security", startAge: 64, annualAmount: 50 }];
    expect(projectRetirement({ ...base, streams }).requiredAtRetirement).toBe(100);
    const early = projectRetirement({ ...base, streams: [{ ...streams[0]!, startAge: 60 }] });
    expect(early.balanceAtRetirement).toBe(200);
    expect(early.requiredAtRetirement).toBe(0);
  });

  it("has no savings answer when already retired and short", () => {
    const result = projectRetirement({ ...base, retirementAge: 60, currentSavings: 10, annualContribution: 0 });
    expect(result).toMatchObject({ depletionAge: 60, extraAnnualSavings: null, earliestRetirementAge: null });
  });

  it("rejects ages, amounts and returns it cannot simulate", () => {
    expect(retirementInputError(base)).toBeNull();
    for (const change of [
      { currentAge: 60.5 }, { retirementAge: 59 }, { endAge: 61 }, { currentSavings: Number.NaN },
      { annualSpending: -1 }, { realReturnAfter: 50 }, { endAge: 200 },
    ]) expect(retirementInputError({ ...base, ...change })).not.toBeNull();
  });

  it("counts whole years to a birthday", () => {
    expect(ageOn("1980-10-11", "2026-10-10")).toBe(45);
    expect(ageOn("1980-10-10", "2026-10-10")).toBe(46);
  });
});
