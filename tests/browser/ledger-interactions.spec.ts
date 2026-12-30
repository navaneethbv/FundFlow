import { readFile } from "node:fs/promises";
import path from "node:path";
import { rolldown } from "rolldown";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";
import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";

let script: string;
let css: string;

test.beforeAll(async () => {
  const root = process.cwd();
  const bundle = await rolldown({
    input: "ledger-interactions-fixture",
    platform: "browser",
    onwarn(warning, warn) { if (warning.code !== "MODULE_LEVEL_DIRECTIVE") warn(warning); },
    resolve: { alias: { "@": root } },
    transform: { define: { "process.env.NODE_ENV": '"production"' }, jsx: "react-jsx" },
    plugins: [{
      name: "ledger-interactions-fixture",
      resolveId(id) {
        if (["ledger-interactions-fixture", "next/navigation", "node:crypto"].includes(id)) return `\0${id}`;
      },
      load(id) {
        if (id === "\0next/navigation") return 'export function useRouter() { return { refresh() {}, push(url) { history.pushState(null, "", url); window.dispatchEvent(new Event("popstate")); } }; }';
        if (id === "\0node:crypto") return 'export function createHash() { throw new Error("server hashing must not run in this fixture"); }';
        if (id === "\0ledger-interactions-fixture") return `
          import { createElement as h, useState, useSyncExternalStore } from "react";
          import { createRoot } from "react-dom/client";
          import LedgerKeyboardNavigation from ${JSON.stringify(path.join(root, "components/transactions/LedgerKeyboardNavigation.tsx"))};
          import BulkEditBar from ${JSON.stringify(path.join(root, "components/transactions/BulkEditBar.tsx"))};
          import TransactionEditor from ${JSON.stringify(path.join(root, "components/transactions/TransactionEditor.tsx"))};
          import TransactionQueryControls from ${JSON.stringify(path.join(root, "components/transactions/TransactionQueryControls.tsx"))};
          import TransactionSortMenu from ${JSON.stringify(path.join(root, "components/transactions/TransactionSortMenu.tsx"))};
          import TableToolbar from ${JSON.stringify(path.join(root, "components/transactions/TableToolbar.tsx"))};
          import AddManualHoldingForm from ${JSON.stringify(path.join(root, "components/investments/AddManualHoldingForm.tsx"))};
          import { parseLedgerQuery, ledgerQueryEntries } from ${JSON.stringify(path.join(root, "lib/ledger-query.ts"))};
          function FiltersFixture() {
            const search = useSyncExternalStore(callback => { window.addEventListener("popstate", callback); return () => window.removeEventListener("popstate", callback); }, () => location.search);
            const state = parseLedgerQuery(Object.fromEntries(new URLSearchParams(search)));
            return h("main", { style: { padding: 16 } }, h("h1", {}, "Transaction filters"),
              h(TransactionQueryControls, { shortcuts: [{ label: "Last 7 days", start: "2026-12-26", end: "2027-01-01" }], key: search, committed: state, entries: ledgerQueryEntries(state), parityEnabled: true, detailsEnabled: true, options: { accounts: [], categories: [], subcategoriesByCategory: {}, merchants: [] } }),
              h(TableToolbar, { bulkTagBar: null, sortMenu: h(TransactionSortMenu, { field: state.sort, direction: state.direction, entries: ledgerQueryEntries(state) }) })
            );
          }
          function Fixture() {
            const [selected, setSelected] = useState(false);
            return h("main", { style: { padding: 16 } },
              h("h1", {}, "Ledger interactions"),
              h(BulkEditBar, { enabled: true }),
              h(LedgerKeyboardNavigation, { enabled: true },
                h("div", { "data-ledger-row": true, "data-ledger-row-id": "11111111-1111-4111-8111-111111111111", tabIndex: 0, "aria-label": "Transaction Coffee" },
                  h("input", { type: "checkbox", "data-bulk-select": true, "data-transaction-id": "11111111-1111-4111-8111-111111111111", "aria-label": "Select Coffee", onChange: event => setSelected(event.currentTarget.checked) }), h("span", {}, "Coffee"),
                  h(TransactionEditor, { detailsEnabled: true, undoEnabled: true, cleared: true, transaction: { id: "11111111-1111-4111-8111-111111111111", merchant: "Coffee", amount: 4.5, currency: "USD" }, note: null, tags: [], splits: [], categories: ["FOOD"], providerCategory: "FOOD" })
                ),
                h("div", { "data-ledger-row": true, "data-ledger-row-id": "22222222-2222-4222-8222-222222222222", tabIndex: 0, "aria-label": "Transaction Rent" }, h("span", {}, "Rent"), h("button", { type: "button", "data-transaction-detail-trigger": true }, "Details for Rent"))
              ),
              h("p", {}, selected ? "selected" : "not selected")
            );
          }
          createRoot(document.getElementById("root")).render(window.filtersFixture ? h(FiltersFixture) : window.holdingFixture ? h("main", { style: { padding: 16 } }, h("h1", {}, "Investments"), h(AddManualHoldingForm, { accounts: [{ source: "manual", id: "account", name: "Brokerage" }] })) : h(Fixture));
        `;
      },
    }],
  });
  try { script = (await bundle.generate({ format: "iife" })).output[0]!.code; } finally { await bundle.close(); }
  const source = path.join(root, "app/globals.css");
  css = (await postcss([tailwind()]).process(await readFile(source, "utf8"), { from: source })).css;
});

for (const width of [375, 1440]) {
  test(`ledger keyboard and bulk interactions at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    const writes: string[] = [];
    await page.route("http://fundflow.test/**", async (route) => {
      const url = new URL(route.request().url());
      if (!url.pathname.startsWith("/api/")) return route.fulfill({ contentType: "text/html", body: `<!doctype html><html lang="en"><head><title>Ledger interactions</title><style>${css}</style></head><body><div id="root"></div></body></html>` });
      writes.push(url.pathname);
      return route.fulfill({ contentType: "application/json", body: JSON.stringify({ updated: 1 }) });
    });
    await page.goto("http://fundflow.test/");
    await page.evaluate(() => {
      const listeners = new Set<EventListenerOrEventListenerObject>();
      const add = window.addEventListener.bind(window);
      const remove = window.removeEventListener.bind(window);
      window.addEventListener = (type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) => {
        if (type.startsWith("fundflow:transaction-detail")) listeners.add(listener);
        add(type, listener, options);
      };
      window.removeEventListener = (type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions) => {
        if (type.startsWith("fundflow:transaction-detail")) listeners.delete(listener);
        remove(type, listener, options);
      };
      Object.assign(window, { detailListenerCount: () => listeners.size });
    });
    await page.addScriptTag({ content: script });
    const row = page.locator("[data-ledger-row]").first();
    await expect(row).toHaveCount(1);
    const listenerCount = () => page.evaluate(() => (window as unknown as { detailListenerCount: () => number }).detailListenerCount());
    await expect.poll(listenerCount).toBe(0);
    await row.focus();
    await page.keyboard.press("j");
    await expect(page.locator("[data-ledger-row]").nth(1)).toBeFocused();
    await page.keyboard.press("k");
    await expect(row).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect.poll(listenerCount).toBe(2);
    await expect(page.getByRole("checkbox", { name: "Cleared" })).toBeChecked();
    await page.getByRole("checkbox", { name: "Cleared" }).uncheck();
    page.once("dialog", dialog => dialog.accept());
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect.poll(listenerCount).toBe(0);
    await row.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("checkbox", { name: "Cleared" })).toBeChecked();
    await page.keyboard.press("Escape");
    await page.keyboard.press("x");
    await expect(page.getByText("1 selected")).toBeVisible();
    await page.getByRole("button", { name: "Add tag" }).click();
    await page.getByLabel("Tag").fill("trip");
    await page.getByRole("button", { name: "Apply" }).click();
    await expect(page.getByText("1 transaction updated")).toBeVisible();
    expect(writes).toContain("/api/transactions/bulk-edit");
    const accessibility = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(accessibility.violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

for (const width of [375, 1440]) {
  test(`query popovers cover the inactive sort trigger at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route("http://fundflow.test/**", route => route.fulfill({ contentType: "text/html", body: `<!doctype html><html lang="en"><head><title>Popover stacking</title><style>${css}</style></head><body><div id="root"></div><script>window.filtersFixture=true</script></body></html>` }));
    await page.goto("http://fundflow.test/transactions");
    await page.addScriptTag({ content: script });
    const sort = page.getByRole("button", { name: "Sort: Date, newest first", exact: true });
    for (const panel of ["Filters", "Date"]) {
      await page.getByRole("button", { name: panel, exact: true }).click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      // Hit testing catches painting and pointer interception, not just page overflow.
      expect(await sort.evaluate(el => {
        const rect = el.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        return hit !== null && hit !== el && !el.contains(hit);
      })).toBe(true);
      if (panel === "Filters") await page.screenshot({ path: info.outputPath("filters-above-sort.png"), fullPage: true });
      await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    }
    await sort.click();
    await expect(page.getByRole("dialog", { name: "Sort transactions" })).toBeVisible();
    await expect(page.getByLabel("Sort by", { exact: true })).toBeFocused();
    await sort.click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(sort).toBeFocused();
  });
}

for (const width of [375, 640, 768, 1440]) {
  test(`amount, status and date filters at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.route("http://fundflow.test/**", route => route.fulfill({ contentType: "text/html", body: `<!doctype html><html lang="en"><head><title>Filters</title><style>${css}</style></head><body><div id="root"></div><script>window.filtersFixture=true</script></body></html>` }));
    await page.goto("http://fundflow.test/transactions?year=2026&day=2026-09-01&page=3");
    await page.addScriptTag({ content: script });
    await expect(page.getByRole("button", { name: "Remove day filter 2026-09-01" })).toBeVisible();
    await page.getByRole("button", { name: "Filters", exact: true }).click();
    const withinViewport = () => page.getByRole("dialog").evaluate(el => {
      const rect = el.getBoundingClientRect();
      return rect.left >= 0 && rect.right <= innerWidth;
    });
    expect(await withinViewport()).toBe(true);
    await page.getByLabel("Minimum amount").fill("50");
    await page.getByLabel("Maximum amount").fill("10");
    await page.getByRole("button", { name: "Apply", exact: true }).click();
    await expect(page.getByRole("alert")).toHaveText("Minimum amount cannot exceed maximum amount.");
    await page.getByLabel("Minimum amount").fill("1.001");
    await page.getByRole("button", { name: "Apply", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("at most two decimal places");
    await page.getByLabel("Minimum amount").fill("0");
    await page.getByLabel("Posting status").selectOption("pending");
    expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations).toEqual([]);
    await page.getByRole("button", { name: "Apply", exact: true }).click();
    await expect(page).toHaveURL(/minAmount=0&maxAmount=10&status=pending/);
    expect(new URL(page.url()).searchParams.has("page")).toBe(false);
    await expect(page.getByRole("button", { name: "Remove posting status filter" })).toBeVisible();
    await page.getByRole("button", { name: "Filters (3)", exact: true }).click();
    await page.screenshot({ path: info.outputPath("amount-status-filters.png"), fullPage: true });
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.getByRole("button", { name: "Date", exact: true }).click();
    expect(await withinViewport()).toBe(true);
    await page.getByLabel("Month", { exact: true }).fill("2026-10");
    await page.getByRole("button", { name: "Apply", exact: true }).click();
    await expect(page.getByRole("button", { name: "Remove day filter 2026-09-01" })).toHaveCount(0);
    await page.getByRole("button", { name: /^Date:/ }).click();
    await page.getByRole("button", { name: "Last 7 days" }).click();
    await expect(page).toHaveURL(/start=2026-12-26/);
    const quick = new URL(page.url()).searchParams;
    expect(quick.get("end")).toBe("2027-01-01");
    expect(quick.has("month")).toBe(false);
    expect(quick.get("status")).toBe("pending");
    await expect(page.getByRole("button", { name: "Date: Last 7 days" })).toBeVisible();
    expect(new URL(page.url()).searchParams.has("year")).toBe(false);
    await page.getByRole("button", { name: "Clear filters", exact: true }).click();
    await expect(page).toHaveURL("http://fundflow.test/transactions");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test("manual holding network failure preserves the accessible draft for retry", async ({ page }) => {
  const failures: string[] = [];
  page.on("pageerror", error => failures.push(error.message));
  let offline = true;
  await page.route("http://fundflow.test/**", route => {
    if (route.request().url().includes("/api/")) return offline ? route.abort("failed") : route.fulfill({ json: { ok: true } });
    return route.fulfill({ contentType: "text/html", body: `<!doctype html><html lang="en"><head><title>Holdings</title><style>${css}</style></head><body><div id="root"></div><script>window.holdingFixture=true</script></body></html>` });
  });
  await page.goto("http://fundflow.test/");
  await page.addScriptTag({ content: script });
  await page.getByRole("button", { name: "Add holding" }).click();
  await page.getByLabel("Security name", { exact: true }).fill("Private fund");
  await page.getByLabel("Quantity", { exact: true }).fill("2");
  await page.getByLabel("Price", { exact: true }).fill("100");
  await expect(page.getByLabel("Account", { exact: true })).toHaveValue("manual:account");
  await expect(page.getByLabel("As of", { exact: true })).toHaveValue(/\d{4}-\d{2}-\d{2}/);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Check your connection");
  await expect(page.getByLabel("Security name", { exact: true })).toHaveValue("Private fund");
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations).toEqual([]);
  offline = false;
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(failures).toEqual([]);
});


for (const width of [375, 1440]) {
  test(`custom range and metadata filters round trip at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.route("http://fundflow.test/**", route => route.fulfill({ contentType: "text/html", body: `<!doctype html><html lang="en"><head><title>Transaction filters</title><style>${css}</style></head><body><div id="root"></div><script>window.filtersFixture=true</script></body></html>` }));
    await page.goto("http://fundflow.test/transactions?sort=amount&day=2024-02-01&page=3");
    await page.addScriptTag({ content: script });
    await page.getByRole("button", { name: "Date", exact: true }).click();
    await page.getByLabel("Start date", { exact: true }).fill("2024-03-01");
    await page.getByLabel("End date", { exact: true }).fill("2024-02-29");
    await page.getByRole("button", { name: "Apply", exact: true }).click();
    await expect(page.getByRole("alert")).toHaveText("Start date cannot be after end date.");
    await page.getByLabel("Start date", { exact: true }).fill("2024-02-29");
    await page.getByRole("button", { name: "Apply", exact: true }).click();
    expect(new URL(page.url()).searchParams.get("start")).toBe("2024-02-29");
    expect(new URL(page.url()).searchParams.has("day")).toBe(false);
    expect(new URL(page.url()).searchParams.has("page")).toBe(false);
    await page.getByRole("button", { name: "Filters", exact: true }).click();
    await page.getByLabel("Tag (exact)", { exact: true }).fill("work");
    await page.getByLabel("Tag status", { exact: true }).selectOption("tagged");
    await page.getByLabel("Note contains", { exact: true }).fill("50%_paid");
    await page.getByLabel("Cleared status", { exact: true }).selectOption("uncleared");
    await page.getByLabel("Transaction source", { exact: true }).selectOption("import");
    await page.getByLabel("Receipt", { exact: true }).selectOption("missing");
    await page.getByLabel("Split", { exact: true }).selectOption("split");
    expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations).toEqual([]);
    await page.getByRole("button", { name: "Apply", exact: true }).click();
    expect(new URL(page.url()).searchParams.get("note")).toBe("50%_paid");
    await expect(page.getByRole("button", { name: "Remove receipt filter" })).toBeVisible();
    await page.getByRole("button", { name: "Remove receipt filter" }).click();
    expect(new URL(page.url()).searchParams.has("receipt")).toBe(false);
    await page.goBack();
    await expect(page.getByRole("button", { name: "Remove receipt filter" })).toBeVisible();
    await page.getByRole("button", { name: "Clear filters", exact: true }).click();
    await expect(page).toHaveURL("http://fundflow.test/transactions?sort=amount");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}


test("transaction drafts survive dismissal and failed saves, and saved notes reopen", async ({ page }) => {
  let failSave = true;
  const writes: unknown[] = [];
  await page.route("http://fundflow.test/**", route => {
    if (route.request().url().includes("/api/transactions/annotate")) {
      writes.push(route.request().postDataJSON());
      return route.fulfill({ status: failSave ? 503 : 200, json: failSave ? { error: "Try again later" } : { ok: true } });
    }
    if (route.request().url().includes("/api/")) return route.fulfill({ json: {} });
    return route.fulfill({ contentType: "text/html", body: `<!doctype html><html lang="en"><head><title>Drafts</title><style>${css}</style></head><body><div id="root"></div></body></html>` });
  });
  await page.goto("http://fundflow.test/");
  await page.addScriptTag({ content: script });
  await page.getByRole("button", { name: "Details for Coffee" }).click();
  await page.getByLabel("Note", { exact: true }).fill("Disposable draft");
  page.once("dialog", dialog => dialog.dismiss());
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Note", { exact: true })).toHaveValue("Disposable draft");
  expect(writes).toHaveLength(0);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Try again later");
  await expect(page.getByLabel("Note", { exact: true })).toHaveValue("Disposable draft");
  failSave = false;
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Details for Coffee" }).click();
  await expect(page.getByLabel("Note", { exact: true })).toHaveValue("Disposable draft");
  await page.getByLabel("Note", { exact: true }).fill("Discard this edit");
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("button", { name: "Details for Coffee" }).click();
  await expect(page.getByLabel("Note", { exact: true })).toHaveValue("Disposable draft");
  expect(writes).toHaveLength(2);
});
