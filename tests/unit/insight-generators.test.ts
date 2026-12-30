import { describe, expect, it } from "vitest";
import { generateInsights, type InsightInputs } from "@/lib/insight-generators";
import type { CanonicalFinanceTransaction } from "@/lib/finance-domain";
const row = (
  id: string,
  date: string,
  amount = 100,
): CanonicalFinanceTransaction => ({
  id,
  sourceTransactionId: id,
  date,
  signedAmount: amount,
  flow: "expense",
  merchant: "Coffee",
  groupKey: "FOOD",
  categoryKey: "FOOD",
  accountId: "a",
  manualAccountId: null,
  pending: false,
  source: "plaid",
});
const input = (
  transactions: CanonicalFinanceTransaction[] = [],
): InsightInputs => ({
  today: "2026-10-10",
  historyStart: "2026-07-01",
  transactions,
  bills: [],
  accounts: [],
  reserves: [],
});
describe("explained insights", () => {
  it("checks only adjacent charge pairs and coalesces split parts", () => {
    const signals = generateInsights(
      input([
        row("a", "2026-10-09"),
        row("b", "2026-10-09"),
        row("c", "2026-10-10"),
        { ...row("split", "2026-10-10", 50), sourceTransactionId: "c" },
      ]),
    );
    expect(
      signals
        .filter((s) => s.type === "double_charge")
        .map((s) => s.subjectKey),
    ).toEqual(["double_charge:a:b"]);
  });
  it("excludes pending, transfers, future dates and differing accounts", () => {
    const signals = generateInsights(
      input([
        { ...row("a", "2026-10-10"), pending: true },
        { ...row("b", "2026-10-10"), groupKey: "TRANSFER_OUT" },
        row("c", "2026-10-11"),
        row("d", "2026-10-10", 10),
        { ...row("e", "2026-10-10", 10), accountId: "b" },
      ]),
    );
    expect(signals).toEqual([]);
  });
  it("explains new merchants and a three-times median spike", () => {
    const signals = generateInsights(
      input([
        row("a", "2026-07-02", 20),
        row("b", "2026-08-02", 30),
        row("c", "2026-09-02", 40),
        row("d", "2026-10-09", 100),
        { ...row("e", "2026-10-10", 120), merchant: "Books" },
      ]),
    );
    expect(
      signals.find((s) => s.type === "merchant_spike")?.details.body,
    ).toContain("median $30.00");
    expect(signals.find((s) => s.type === "new_merchant")?.subjectKey).toBe(
      "new_merchant:e",
    );
  });
  it("paces categories using three complete months and nets refunds", () => {
    const history = [
      row("a", "2026-07-02"),
      row("b", "2026-08-02"),
      row("c", "2026-09-02"),
      row("d", "2026-10-09", 300),
    ];
    expect(
      generateInsights(input(history)).some((s) => s.type === "category_spike"),
    ).toBe(true);
    expect(
      generateInsights(
        input([...history, row("refund", "2026-10-09", -290)]),
      ).some((s) => s.type === "category_spike"),
    ).toBe(false);
    expect(
      generateInsights({ ...input(history), historyStart: "2026-09-01" }).some(
        (s) => s.type === "category_spike",
      ),
    ).toBe(false);
  });
  it("uses only completed calendar months for savings, requiring income in both", () => {
    const tx = [
      row("a", "2026-08-02", 50),
      row("b", "2026-09-02", 90),
      { ...row("i", "2026-08-01", -100), flow: "income" as const },
      { ...row("j", "2026-09-01", -100), flow: "income" as const },
    ];
    const signal = generateInsights(
      input([...tx, row("huge", "2026-10-10", 10000)]),
    ).find((s) => s.type === "savings_rate_change");
    expect(signal?.details.body).toContain("50.0% then 10.0%");
    expect(
      generateInsights(input(tx.slice(0, 3))).some(
        (s) => s.type === "savings_rate_change",
      ),
    ).toBe(false);
  });
  it("rotates idle cash monthly and never treats unknown balances as zero", () => {
    const data = {
      ...input(),
      accounts: [
        {
          id: "a",
          name: "Reserve",
          balance: 6000,
          opened: "2026-01-01",
          lastActivity: null,
        },
        {
          id: "b",
          name: "Unknown",
          balance: null,
          opened: "2026-01-01",
          lastActivity: null,
        },
      ],
    };
    expect(generateInsights(data).map((s) => s.subjectKey)).toEqual([
      "idle_cash:a:2026-10-01",
    ]);
    expect(
      generateInsights({ ...data, today: "2026-11-01" })[0]?.subjectKey,
    ).toBe("idle_cash:a:2026-11-01");
    expect(
      generateInsights({
        ...data,
        accounts: [{ ...data.accounts[0]!, lastActivity: "2026-10-01" }],
      }),
    ).toEqual([]);
  });
  it("explains overdue payment uncertainty and reserve gaps", () => {
    const signals = generateInsights({
      ...input(),
      bills: [
        {
          id: "rent",
          name: "Rent",
          dueDate: "2026-10-01",
          amount: 1000,
          overdue: true,
        },
      ],
      reserves: [{ id: "g", name: "Emergency", target: 5000, funded: 4000 }],
    });
    expect(signals.map((s) => s.type)).toEqual([
      "bill_overdue",
      "goal_reserve_depleted",
    ]);
    expect(signals[1]?.details.body).toContain("gap of $1,000.00");
  });
  it("totals bank fees per account after refunds", () => {
    const fee = (id: string, amount: number, accountId = "a", date = "2026-09-02") => ({
      ...row(id, date, amount), groupKey: "BANK_FEES", categoryKey: "BANK_FEES", accountId, merchant: id,
    });
    const signals = generateInsights({
      ...input([fee("one", 12), fee("two", 35), fee("back", -35), fee("small", 9, "b"), fee("old", 90, "b", "2026-07-02")]),
      accountNames: new Map([["a", "Checking"]]),
    }).filter((s) => s.type === "bank_fees");
    expect(signals).toHaveLength(1);
    expect(signals[0]?.subjectKey).toBe("bank_fees:a:2026-10");
    expect(signals[0]?.details.body).toContain("Checking: $12.00 from 2 charges");
  });
  it("reports the first uncovered bill, counting income that lands first", () => {
    const outlook = (events: { name: string; date: string; amount: number }[]) => generateInsights({
      ...input(), cashOutlook: [{ accountId: "a", name: "Checking", balance: 500, events }],
    });
    const rent = { name: "Rent", date: "2026-10-15", amount: 900 };
    const signals = outlook([{ name: "Power", date: "2026-10-20", amount: 80 }, rent]);
    expect(signals.map((s) => s.subjectKey)).toEqual(["bill_not_covered:a:2026-10-15"]);
    expect(signals[0]?.details.body).toContain("$400.00 short");
    expect(outlook([rent, { name: "Pay", date: "2026-10-15", amount: -1000 }])).toEqual([]);
    expect(outlook([rent, { name: "Pay", date: "2026-10-16", amount: -1000 }])).toHaveLength(1);
  });
  it("compares commitments with median income from three full months", () => {
    const pay = (id: string, date: string, amount: number) => ({ ...row(id, date, -amount), flow: "income" as const, groupKey: "INCOME" });
    const incomes = [pay("j", "2026-07-01", 4000), pay("a", "2026-08-01", 9000), pay("s", "2026-09-01", 4000)];
    const types = (commitments: number | null, rows = incomes) =>
      generateInsights({ ...input(rows), monthlyCommitments: commitments }).map((s) => s.type).filter((t) => t === "fixed_commitments_ratio");
    expect(types(2000)).toHaveLength(1);
    expect(types(1999)).toHaveLength(0);
    expect(types(null)).toHaveLength(0);
    expect(types(3000, incomes.slice(1))).toHaveLength(0);
  });
  it("reports a net worth milestone only the first time it is reached", () => {
    const keys = (values: number[], lastMonth = "2026-10") => generateInsights({
      ...input(),
      netWorthHistory: values.map((value, i) => ({ month: i === values.length - 1 ? lastMonth : `2026-0${i + 1}`, value })),
    }).map((s) => s.subjectKey);
    expect(keys([90_000, 120_000])).toEqual(["net_worth_milestone:100000"]);
    expect(keys([110_000, 90_000, 120_000])).toEqual([]);
    expect(keys([-500, 20])).toEqual(["net_worth_milestone:0"]);
    expect(keys([1_900_000, 2_100_000])).toEqual(["net_worth_milestone:2000000"]);
    expect(keys([120_000])).toEqual([]);
    expect(keys([90_000, 120_000], "2026-09")).toEqual([]);
  });
});
