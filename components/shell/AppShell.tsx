import type { ReactNode } from "react";
import AppSidebar, { type AppShellActive } from "@/components/shell/AppSidebar";
import CommandPalette from "@/components/CommandPalette";
import KeyboardShortcutsListener from "@/components/shell/KeyboardShortcutsListener";
import { getEnabledNavItems } from "@/components/shell/nav-model";
import { SETTINGS_SECTIONS } from "@/components/settings/settings-nav";
import { dashboardUrl } from "@/lib/drilldown";
import { isFeatureEnabled } from "@/lib/feature-flags";

const EXTRA_COMMANDS = [
  { label: "Plan view", href: dashboardUrl({ view: "plan" }), hint: "Budgets, bills, debt" },
  { label: "Wealth view", href: dashboardUrl({ view: "wealth" }), hint: "Net worth and breakdowns" },
  { label: "Find a bill", href: "/transactions/search", hint: "Search by provider or exact amount" },
  { label: "Receipts", href: "/transactions/receipts", hint: "Receipt inbox and matches" },
  { label: "Review", href: "/review", hint: "Monthly review" },
  { label: "Color themes", href: "/settings?section=display", hint: "Ten light and ten dark palettes" },
  { label: "Export CSV", href: "/api/export/csv", hint: "Privacy-safe download" },
  { label: "Export QIF", href: "/api/export/qif", hint: "Quicken/GnuCash download" },
  { label: "Tax CSV", href: "/api/export/csv?scope=tax", hint: "Tax-tagged download" },
];

const SETTINGS_COMMANDS = SETTINGS_SECTIONS.map((section) => ({
  label: `Settings: ${section.label}`,
  href: `/settings?section=${section.key}`,
  hint: section.hint,
}));

export default function AppShell({
  active,
  email,
  skeleton = false,
  children,
}: Readonly<{
  active: AppShellActive;
  email?: string | null;
  skeleton?: boolean;
  children: ReactNode;
}>) {
  const commands = [
    ...getEnabledNavItems().map((item) => ({ label: item.label, href: item.href, hint: item.hint })),
    ...EXTRA_COMMANDS,
    ...SETTINGS_COMMANDS,
    ...(isFeatureEnabled("weeklyReview") ? [{ label: "Weekly review", href: "/review/weekly", hint: "Five-step weekly ritual" }] : []),
  ];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <CommandPalette items={commands} />
      <KeyboardShortcutsListener />
      <div className="md:flex">
        <AppSidebar active={active} email={email} skeleton={skeleton} />
        <main
          id="main-content"
          tabIndex={-1}
          className="w-full min-w-0 px-4 pb-4"
        >
          <div className="space-y-4">{children}</div>
        </main>
      </div>
    </div>
  );
}
