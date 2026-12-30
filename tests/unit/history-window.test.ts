import { expect, it } from "vitest";
import { historyWindow } from "@/components/accounts/NetWorthHero";

it("uses one inclusive calendar window across sparse currency snapshots", () => {
  const series = {
    USD: [{ date: "2026-12-31", value: 4 }, { date: "2027-01-06", value: 8 }],
    EUR: [{ date: "2026-12-30", value: 3 }],
  };
  expect(historyWindow(series, 7)).toEqual({ USD: series.USD });
  expect(historyWindow(series, 0)).toEqual(series);
  expect(historyWindow({}, 7)).toEqual({});
});
