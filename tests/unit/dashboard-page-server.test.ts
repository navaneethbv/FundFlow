import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

let featureFlagMap: Record<string, boolean> = {
  dashboardWidgets: true,
  goalsV2: false,
  onboardingTour: false,
  releaseHighlights: false,
};

vi.mock("@/lib/feature-flags", () => ({
  isFeatureEnabled: (flag: string) => featureFlagMap[flag] ?? true,
}));

vi.mock("@/components/shell/AppShell", () => ({
  default: ({ active, children }: { active: string; children: React.ReactNode }) =>
    createElement("div", { "data-testid": "app-shell", "data-active-view": active }, children),
}));

vi.mock("@/components/shell/PageHeader", () => ({
  default: ({ title, actions }: { title: string; actions?: React.ReactNode }) =>
    createElement("header", { "data-testid": "page-header" }, title, actions),
}));

vi.mock("@/components/AutoRefresh", () => ({
  default: () => createElement("div", { "data-testid": "auto-refresh" }),
}));

vi.mock("@/components/ConnectBankButton", () => ({
  default: () => createElement("button", null, "Connect bank"),
}));

vi.mock("@/components/dashboard/DashboardHeaderActions", () => ({
  default: () => createElement("div", { "data-testid": "header-actions" }),
}));

vi.mock("@/components/dashboard/DashboardToolbar", () => ({
  default: () => createElement("div", { "data-testid": "dashboard-toolbar" }),
}));

vi.mock("@/components/dashboard/DashboardViewTabs", () => ({
  default: ({ activeView }: { activeView: string }) =>
    createElement("div", { "data-testid": "dashboard-view-tabs", "data-tab": activeView }),
}));

vi.mock("@/components/dashboard/FreshnessBanner", () => ({
  default: ({ brokenBanks, isStale }: { brokenBanks: unknown[]; isStale: boolean }) =>
    createElement(
      "div",
      {
        "data-testid": "freshness-banner",
        "data-broken": brokenBanks.length,
        "data-stale": String(isStale),
      },
    ),
}));

vi.mock("@/components/dashboard/ScopeChips", () => ({
  default: ({ dashboardScope }: { dashboardScope: string }) =>
    createElement("div", { "data-testid": "scope-chips", "data-scope": dashboardScope }),
}));

vi.mock("@/components/dashboard/PriorityRail", () => ({
  default: () => createElement("div", { "data-testid": "priority-rail" }),
}));

vi.mock("@/components/dashboard/OverviewView", () => ({
  default: ({
    selectedLedgerAccountId,
    extraParams,
  }: {
    selectedLedgerAccountId?: string;
    extraParams?: Record<string, string | undefined>;
  }) =>
    createElement("div", {
      "data-testid": "overview-view",
      "data-selected-ledger-account": selectedLedgerAccountId,
      "data-has-extra-params": String(Boolean(extraParams)),
    }),
}));

vi.mock("@/components/dashboard/MonitorView", () => ({
  default: ({ netWorth }: { netWorth?: number }) =>
    createElement("div", { "data-testid": "monitor-view", "data-net-worth": netWorth }),
}));

vi.mock("@/components/dashboard/PlanView", () => ({
  default: ({
    billsGrouping,
    weeklyReport,
  }: {
    billsGrouping: string;
    weeklyReport?: unknown;
  }) =>
    createElement(
      "div",
      {
        "data-testid": "plan-view",
        "data-bills-grouping": billsGrouping,
        "data-has-weekly-report": String(Boolean(weeklyReport)),
      },
    ),
}));

vi.mock("@/components/dashboard/WealthView", () => ({
  default: () => createElement("div", { "data-testid": "wealth-view" }),
}));

const { mockDashboardData } = vi.hoisted(() => ({
  mockDashboardData: {
    accounts: [{ id: "acc-1", name: "Checking", mask: "1234", type: "depository", current_balance: 1000 }],
    // Deliberately diverges from computeNetWorth(accounts) (which would be
    // 1000): a manual asset makes the composed snapshot the only correct
    // source for the Overview headline (PR-1 regression).
    netWorthSnapshot: { assets: 401000, liabilities: 0, netWorth: 401000 },
    availableMonths: ["2026-08", "2026-09"],
    selectedMonth: "2026-09",
    // The load day this snapshot was keyed on (M-11).
    today: "2026-09-06",
    monthlyIncome: [
      { month: "2026-08", amount: 5000 },
      { month: "2026-09", amount: 14.34 },
    ],
    monthlySpending: [
      { month: "2026-08", amount: 3000 },
      { month: "2026-09", amount: 6109.75 },
    ],
    currentMonthIncome: 5000,
    currentMonthExpenses: 3000,
    budgetEnvelopes: [{ id: "b1", status: "ok" }],
    spendingAnomalies: [],
    cashFlowForecast: { lowBalanceRisk: false },
    syncIsStale: false,
    lastSyncAgoMinutes: 5,
    spendPerPerson: [],
  },
}));

vi.mock("@/lib/dashboard-cache", () => ({
  getCachedDashboardData: vi.fn().mockResolvedValue(mockDashboardData),
}));

vi.mock("@/lib/dashboard", () => ({
  getDashboardData: vi.fn().mockResolvedValue(mockDashboardData),
}));

vi.mock("@/lib/recent-transactions", () => ({
  getRecentTransactions: vi.fn().mockResolvedValue([]),
}));

vi.mock("@/lib/goals", () => ({
  getGoals: vi.fn().mockResolvedValue([]),
}));

vi.mock("@/lib/goals-data", () => ({
  loadGoalsPageData: vi.fn().mockResolvedValue({ goals: [] }),
}));

vi.mock("@/lib/weekly-delivery-history", () => ({
  loadLatestWeeklyDelivery: vi.fn().mockResolvedValue({ id: "rep-1", created_at: "2026-09-01" }),
}));

let mockItems: Array<{ id: string; institution_name: string | null; status: string | null }> = [
  { id: "item-1", institution_name: "Chase", status: "ok" },
];
let mockHouseholds: Array<{ id: string }> = [{ id: "hh-1" }];

function createChainableQuery(resolvedData: unknown = []) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "neq", "order", "limit", "filter", "range", "in", "is"];
  for (const m of methods) {
    chain[m] = vi.fn().mockReturnValue(chain);
  }
  chain.maybeSingle = vi.fn().mockResolvedValue({ data: resolvedData });
  chain.single = vi.fn().mockResolvedValue({ data: resolvedData });
  chain.then = (resolve: (value: { data: unknown; error: null }) => unknown) =>
    Promise.resolve({ data: resolvedData, error: null }).then(resolve);
  return chain;
}

let mockSupabase: ReturnType<typeof createMockSupabase>;

function createMockSupabase() {
  return {
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: { id: "user-1", email: "user@example.com" } },
      }),
    },
    from: vi.fn().mockImplementation((table: string) => {
      if (table === "plaid_items") {
        return createChainableQuery(mockItems);
      }
      if (table === "households") {
        return createChainableQuery(mockHouseholds);
      }
      if (table === "profiles") {
        return createChainableQuery({
          full_name: "Alex Smith",
          display_name: "Alex",
          dashboard_prefs: {},
        });
      }
      return createChainableQuery([]);
    }),
  };
}

vi.mock("@/lib/supabase/server", () => ({
  createClient: () => Promise.resolve(mockSupabase),
}));

import DashboardPage from "@/app/dashboard/page";

beforeEach(() => {
  featureFlagMap = { dashboardWidgets: true, goalsV2: false, onboardingTour: false, releaseHighlights: false };
  mockItems = [{ id: "item-1", institution_name: "Chase", status: "ok" }];
  mockHouseholds = [{ id: "hh-1" }];
  mockSupabase = createMockSupabase();
});

describe("DashboardPage Server Component", () => {
  it("renders overview view by default when widgets are enabled", async () => {
    const element = await DashboardPage({
      searchParams: Promise.resolve({}),
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain('data-active-view="overview"');
    expect(html).toContain('data-testid="overview-view"');
    expect(html).toContain('data-testid="scope-chips"');
    expect(html).toContain('data-testid="page-header">Dashboard');
    expect(html).toContain("Filters, views and financial status");
  });

  it("feeds MonitorView the composed net-worth snapshot, not connected-accounts-only", async () => {
    const element = await DashboardPage({
      searchParams: Promise.resolve({ view: "monitor" }),
    });
    const html = renderToStaticMarkup(element);

    // computeNetWorth(accounts) would be 1000 (connected checking only); the
    // composed snapshot's 401000 includes the manual asset and must be what
    // Monitor's net-worth delta is computed from (PR-1 regression).
    expect(html).toContain('data-net-worth="401000"');
  });

  it("passes selectedLedgerAccountId and extraParams from searchParams to OverviewView", async () => {
    const element = await DashboardPage({
      searchParams: Promise.resolve({
        view: "overview",
        ledgerAccount: "acct-selected-ledger",
      }),
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain('data-testid="overview-view"');
    expect(html).toContain('data-selected-ledger-account="acct-selected-ledger"');
    expect(html).toContain('data-has-extra-params="true"');
  });

  it("renders empty state when no banks are connected", async () => {
    mockItems = [];

    const element = await DashboardPage({
      searchParams: Promise.resolve({}),
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain("No banks connected");
    expect(html).toContain("Connect bank");
    expect(html).not.toContain('data-testid="overview-view"');
  });

  it.each([
    { view: "monitor", expectedView: "monitor", expectedTestId: "monitor-view" },
    { view: "wealth", expectedView: "wealth", expectedTestId: "wealth-view" },
  ])("renders $view view when view=$view", async ({ view, expectedView, expectedTestId }) => {
    const element = await DashboardPage({
      searchParams: Promise.resolve({ view }),
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain(`data-active-view="${expectedView}"`);
    expect(html).toContain(`data-testid="${expectedTestId}"`);
  });

  it("renders plan view with weekly report and monthly bills grouping", async () => {
    const element = await DashboardPage({
      searchParams: Promise.resolve({ view: "plan", bills: "monthly" }),
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain('data-active-view="plan"');
    expect(html).toContain('data-testid="plan-view"');
    expect(html).toContain('data-bills-grouping="monthly"');
    expect(html).toContain('data-has-weekly-report="true"');
  });

  it("handles multi-value search parameters safely via firstSearchParam", async () => {
    const element = await DashboardPage({
      searchParams: Promise.resolve({
        view: ["plan", "monitor"],
        accountId: ["acc-1", "acc-2"],
        scope: ["household", "mine"],
      }),
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain('data-active-view="plan"');
    expect(html).toContain('data-testid="plan-view"');
    expect(html).toContain('data-scope="household"');
  });

  it("supports goalsV2 feature flag pathway", async () => {
    featureFlagMap = { dashboardWidgets: true, goalsV2: true, onboardingTour: false, releaseHighlights: false };

    const element = await DashboardPage({
      searchParams: Promise.resolve({ view: "plan" }),
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain('data-active-view="plan"');
    expect(html).toContain('data-testid="plan-view"');
  });

  it("defaults to monitor view when dashboardWidgets feature flag is disabled", async () => {
    featureFlagMap = { dashboardWidgets: false, goalsV2: false, onboardingTour: false, releaseHighlights: false };

    const element = await DashboardPage({
      searchParams: Promise.resolve({}),
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain('data-active-view="monitor"');
    expect(html).toContain('data-testid="monitor-view"');
  });

  it("renders freshness banner with broken banks and stale sync state", async () => {
    mockItems = [{ id: "item-1", institution_name: "Wells Fargo", status: "error" }];

    const element = await DashboardPage({
      searchParams: Promise.resolve({}),
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain('data-testid="freshness-banner"');
    expect(html).toContain('data-broken="1"');
  });

  it("handles unauthenticated / guest user state cleanly", async () => {
    mockSupabase.auth.getUser.mockResolvedValueOnce({ data: { user: null } });

    const element = await DashboardPage({
      searchParams: Promise.resolve({}),
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain('data-active-view="overview"');
    expect(html).toContain('data-testid="overview-view"');
  });

  it("accepts drilldown query parameters category, sub, and merchant", async () => {
    const element = await DashboardPage({
      searchParams: Promise.resolve({
        view: "monitor",
        category: "Food & Dining",
        sub: "Restaurants",
        merchant: "Starbucks",
        itemId: "item-1",
      }),
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain('data-active-view="monitor"');
    expect(html).toContain('data-testid="monitor-view"');
  });
});
