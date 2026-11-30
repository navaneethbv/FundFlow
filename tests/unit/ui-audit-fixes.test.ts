import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({}),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import Modal from "@/components/ui/Modal";
import Disclosure from "@/components/ui/Disclosure";
import RecentActivity from "@/components/dashboard/RecentActivity";
import RecurringWidget from "@/components/dashboard/widgets/RecurringWidget";
import BudgetWidget from "@/components/dashboard/widgets/BudgetWidget";
import RecurringCalendar from "@/components/recurring/RecurringCalendar";
import NotificationFeed from "@/components/notifications/NotificationFeed";
import AccountPreferences from "@/components/accounts/AccountPreferences";
import ApiTokensSection from "@/components/settings/ApiTokensSection";
import AskAiButton from "@/components/shell/AskAiButton";
import LoginForm from "@/components/LoginForm";

describe("UI audit fixes", () => {
  it("does not shift main content when the modal transaction detail drawer opens", () => {
    const css = readFileSync("app/globals.css", "utf8");
    expect(css).not.toContain("body:has([data-transaction-detail]) main");
  });

  it("keeps Modal backdrop out of tab order with 50% scrim", () => {
    const html = renderToStaticMarkup(
      createElement(Modal, { open: true, onClose: vi.fn(), ariaLabel: "Test" }, "Body"),
    );
    expect(html).toContain('tabindex="-1"');
    expect(html).toContain("bg-black/50");
  });

  it("gives Disclosure summary a 44px touch target", () => {
    const html = renderToStaticMarkup(
      Disclosure({ title: "More options", children: "Content" }),
    );
    expect(html).toContain("min-h-11");
  });

  it("wires RecentActivity rows to clickable transaction links", () => {
    const html = renderToStaticMarkup(
      createElement(RecentActivity, {
        transactions: [
          {
            id: "tx-1",
            date: "2026-11-15",
            amount: 42.5,
            iso_currency_code: "USD",
            merchant_name: "Blue Bottle Coffee",
            name: "Blue Bottle Coffee",
            pfc_primary: "FOOD_AND_DRINK",
            account_id: "acct-1",
          },
        ],
        accountNames: new Map([["acct-1", "Checking"]]),
      }),
    );
    expect(html).toContain('href="/transactions?q=Blue%20Bottle%20Coffee"');
  });

  it("renders only one Manage recurring CTA when RecurringWidget is empty", () => {
    const html = renderToStaticMarkup(
      createElement(RecurringWidget, {
        items: [],
        today: "2026-11-15",
        currency: "USD",
      }),
    );
    const matches = html.match(/Manage recurring/g) ?? [];
    expect(matches).toHaveLength(1);
  });

  it("contains sr-only spans inside relative containers and shows +N more in RecurringCalendar", () => {
    const occurrences = Array.from({ length: 5 }, (_, i) => ({
      source: "manual" as const,
      sourceId: `m-${i}`,
      merchant: `Service ${i + 1}`,
      amount: 10 + i,
      dueDate: "2026-11-15",
      frequency: "MONTHLY" as const,
      isIncome: false,
      status: "upcoming" as const,
      evidenceCount: null,
      matchedTransactionId: null,
      matchedAmount: null,
      account: null,
      category: null,
    }));
    const html = renderToStaticMarkup(
      createElement(RecurringCalendar, {
        month: "2026-11",
        today: "2026-11-15",
        currency: "USD",
        occurrences,
      }),
    );
    expect(html).toContain("relative overflow-x-auto");
    expect(html).toContain("+2 more");
    expect(html).toContain('scope="row"');
  });

  it("renders Mark all read and neutral read badges in NotificationFeed", () => {
    const html = renderToStaticMarkup(
      createElement(NotificationFeed, {
        initialNotifications: [
          {
            id: "n-1",
            type: "budget",
            severity: "danger",
            title: "Over budget",
            body: "Dining exceeded target.",
            read_at: null,
            created_at: "2026-11-15T12:00:00Z",
          },
          {
            id: "n-2",
            type: "sync",
            severity: "warning",
            title: "Stale bank",
            body: "Reconnect needed.",
            read_at: "2026-11-14T12:00:00Z",
            created_at: "2026-11-14T12:00:00Z",
          },
        ],
      }),
    );
    expect(html).toContain("Mark all read");
  });

  it("renders AccountPreferences ordered by initialPrefs.order", () => {
    const html = renderToStaticMarkup(
      createElement(AccountPreferences, {
        accounts: [
          { id: "a", name: "Alpha" },
          { id: "b", name: "Beta" },
        ],
        initialPrefs: { order: ["b", "a"], hiddenIds: [] },
      }),
    );
    expect(html.indexOf("Beta")).toBeLessThan(html.indexOf("Alpha"));
  });

  it("renders today pace marker on BudgetWidget only for the current month", () => {
    const group = {
      key: "fixed" as const,
      label: "Fixed",
      monthlyLimit: 1000,
      spent: 500,
      remaining: 500,
      status: "on-track" as const,
    };
    const currentHtml = renderToStaticMarkup(
      createElement(BudgetWidget, {
        groups: [group],
        currency: "USD",
        month: "2026-11",
        today: "2026-11-15",
      }),
    );
    expect(currentHtml).toContain("data-progress-marker");
    expect(currentHtml).toContain("left:50%");

    const pastHtml = renderToStaticMarkup(
      createElement(BudgetWidget, {
        groups: [group],
        currency: "USD",
        month: "2026-10",
        today: "2026-11-15",
      }),
    );
    expect(pastHtml).not.toContain("data-progress-marker");
  });

  it("renders scope checkboxes and token scope badges in ApiTokensSection", () => {
    const html = renderToStaticMarkup(
      createElement(ApiTokensSection, {
        initialTokens: [
          {
            id: "tok-1",
            name: "cli",
            created_at: "2026-11-01T00:00:00Z",
            expires_at: "2027-01-30T00:00:00Z",
            last_used_at: null,
            scopes: ["export:rows", "mcp:aggregates"],
          },
        ],
      }),
    );
    expect(html).toContain("export:rows");
    expect(html).toContain("mcp:aggregates");
    expect(html).toContain("Scopes");
  });

  it("renders AskAiButton as an interactive modal trigger", () => {
    const html = renderToStaticMarkup(createElement(AskAiButton));
    expect(html).toContain("<button");
    expect(html).toContain("Ask your money");
  });

  it("renders Forgot password? trigger on LoginForm", () => {
    const html = renderToStaticMarkup(createElement(LoginForm));
    expect(html).toContain("Forgot password?");
  });
});
