import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import type { AccountsPageData } from "@/lib/accounts-page";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

import NetWorthHero, { historyWindow } from "@/components/accounts/NetWorthHero";

it("uses one inclusive calendar window across sparse currency snapshots", () => {
  const series = {
    USD: [{ date: "2026-12-31", value: 4 }, { date: "2027-01-06", value: 8 }],
    EUR: [{ date: "2026-12-30", value: 3 }],
  };
  expect(historyWindow(series, 7)).toEqual({ USD: series.USD });
  expect(historyWindow(series, 0)).toEqual(series);
  expect(historyWindow({}, 7)).toEqual({});
});

it("offers a range the page did not load only when it can load it", () => {
  const summary = {
    currencies: ["USD"],
    netWorth: [{ currency: "USD", amount: 5 }],
    netWorthSeries: {},
    netWorthMonthChange: {},
  } as unknown as AccountsPageData["summary"];
  const base = { summary, historyStartsOn: null, loadedDays: 30 };
  const local = renderToStaticMarkup(createElement(NetWorthHero, base));
  expect(local).toContain("Last 30 days");
  expect(local).not.toContain("Last 90 days");
  const linked = renderToStaticMarkup(createElement(NetWorthHero, {
    ...base, rangeHrefs: { 90: "/accounts?range=90", 365: "/accounts?range=365" },
  }));
  expect(linked).toContain('<option value="30" selected="">');
  expect(linked).toContain("Last 365 days");
});
