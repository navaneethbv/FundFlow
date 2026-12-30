import { readFile } from "node:fs/promises";
import path from "node:path";
import { rolldown } from "rolldown";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";
import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";

let script: string, css: string;

test.beforeAll(async () => {
  const root = process.cwd();
  const file = (name: string) => JSON.stringify(path.join(root, name));
  const bundle = await rolldown({
    input: "fixture",
    platform: "browser",
    onwarn(warning, warn) {
      if (warning.code !== "MODULE_LEVEL_DIRECTIVE") warn(warning);
    },
    resolve: { alias: { "@": root } },
    transform: { define: { "process.env.NODE_ENV": '"production"' }, jsx: "react-jsx" },
    plugins: [
      {
        name: "fixture",
        resolveId(id) {
          if (["fixture", "next/navigation"].includes(id)) return `\0${id}`;
          if (id === "@/lib/supabase/client") return "\0supabase";
        },
        load(id) {
          if (id === "\0next/navigation")
            return "export function useRouter() { return { push(href) { document.body.dataset.pushed = href; } }; }";
          // Stands in for the owner's stored preferences, including an unrelated one.
          if (id === "\0supabase")
            return `export function createClient() { return {
              auth: { getUser: async () => ({ data: { user: { id: "owner" } } }) },
              from: () => ({
                select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { dashboard_prefs: { sidebarCollapsed: true } }, error: null }) }) }),
                update: (row) => ({ eq: async () => { document.body.dataset.saved = JSON.stringify(row); return { error: null }; } }),
              }),
            }; }`;
          if (id === "\0fixture")
            return `
        import { createElement as h } from "react"; import { createRoot } from "react-dom/client";
        import History from ${file("components/accounts/NetWorthHero.tsx")};
        import Income from ${file("components/investments/InvestmentIncomePanel.tsx")};
        import Rebalance from ${file("components/investments/RebalancePlanner.tsx")};
        import Retirement from ${file("components/planning/RetirementPlanner.tsx")};
        import { buildInvestmentIncome } from ${file("lib/investment-income.ts")};
        const pay = (date, amount, securityName, ticker) => ({ date, amount: -amount, txnType: "cash", txnSubtype: "dividend", currency: "USD", securityId: ticker, securityName, ticker });
        createRoot(document.getElementById("root")).render(h("div", { className: "space-y-6" },
          h(History, { historyStartsOn: null, loadedDays: 30, rangeHrefs: { 90: "/accounts?range=90", 365: "/accounts?range=365" }, summary: { currencies: ["USD"], netWorth: [{ currency: "USD", amount: 8000 }], netWorthMonthChange: {}, netWorthSeries: { USD: [{ date: "2026-09-02", value: 2000 }, { date: "2026-10-01", value: 8000 }] } } }),
          h(Rebalance, { initial: null, currency: "USD", subtotals: [{ label: "Funds", subtotal: 70000 }, { label: "Bonds", subtotal: 20000 }, { label: "Cash", subtotal: 10000 }, { label: "Unclassified", subtotal: 500 }] }),
          h(Income, { income: buildInvestmentIncome([pay("2026-03-10", 120.5, "Total Market Index Fund With A Long Name", "TMKT"), pay("2026-06-10", 131, "Total Market Index Fund With A Long Name", "TMKT"), pay("2026-09-10", 44.25, "Bond Fund", "BND")], "2026-10-10") }),
          h(Retirement, { age: 45, currentSavings: 180000, monthlyContribution: 900, monthlySpending: 4000 }),
        ));`;
        },
      },
    ],
  });
  try {
    script = (await bundle.generate({ format: "iife" })).output[0]!.code;
  } finally {
    await bundle.close();
  }
  const source = path.join(root, "app/globals.css");
  css = (await postcss([tailwind()]).process(await readFile(source, "utf8"), { from: source })).css;
});

for (const width of [375, 1440])
  for (const theme of ["light", "dark"]) {
    test(`targets, income and retirement at ${width}px in ${theme}`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 900 });
      await page.route("http://fundflow.test/**", (route) =>
        route.fulfill({
          contentType: "text/html",
          body: `<!doctype html><html lang="en" data-theme="${theme}"><head><title>Portfolio and retirement</title><style>${css}</style></head><body><main style="padding:16px;max-width:1100px;margin:auto"><h1>Portfolio and retirement</h1><div id="root"></div></main></body></html>`,
        }),
      );
      await page.goto("http://fundflow.test/");
      await page.addScriptTag({ content: script });

      // A loaded range filters in place; a longer one loads a new page.
      const range = page.getByLabel("Net worth history range");
      await range.selectOption("7");
      await expect(range).toHaveValue("7");
      expect(await page.evaluate(() => document.body.dataset.pushed)).toBeUndefined();
      await range.selectOption("365");
      expect(await page.evaluate(() => document.body.dataset.pushed)).toBe("/accounts?range=365");

      // Targets must total 100%, then save without dropping other preferences.
      await page.getByLabel("Funds %").fill("60");
      await page.getByRole("button", { name: "Save targets" }).click();
      await expect(page.getByText("They must add up to 100%.")).toBeVisible();
      await page.getByLabel("Bonds %").fill("40");
      await page.getByRole("button", { name: "Save targets" }).click();
      await expect(page.getByText("Targets saved.")).toBeVisible();
      expect(JSON.parse((await page.evaluate(() => document.body.dataset.saved))!)).toEqual({
        dashboard_prefs: {
          sidebarCollapsed: true,
          allocationTargets: { band: 5, weights: { Stocks: 0, Funds: 60, Bonds: 40, Cash: 0, Crypto: 0, Other: 0 } },
        },
      });
      await page.getByLabel("New money to invest (USD)").fill("1000");
      await expect(page.getByRole("row", { name: /Bonds/ })).toContainText("Buy $1,000.00");
      await page.getByLabel("Allow selling to reach the targets").check();
      await expect(page.getByRole("row", { name: /^Cash/ })).toContainText("Use $10,000.00");

      // Adding income improves the plan; clearing a field never becomes a zero.
      await expect(page.getByText(/stop covering your spending at age/)).toBeVisible();
      await page.getByRole("button", { name: "Add income" }).click();
      await page.getByLabel("Per month", { exact: true }).fill("3500");
      await expect(page.getByText(/your savings last through age 95/)).toBeVisible();
      await page.getByLabel("Retirement age").fill("");
      await expect(page.getByText("Ages must be whole numbers from 0 to 120.")).toBeVisible();
      await page.getByLabel("Retirement age").fill("65");

      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations).toEqual([]);
      await page.screenshot({ path: testInfo.outputPath("page.png"), fullPage: true });
    });
  }
