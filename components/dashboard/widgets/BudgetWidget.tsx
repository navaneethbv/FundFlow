"use client";

import { useState } from "react";
import type { BudgetEnvelope } from "@/lib/planning";
import WidgetShell from "@/components/dashboard/widgets/WidgetShell";
import ButtonLink from "@/components/ui/ButtonLink";
import ProgressBar, { type ProgressBarTone } from "@/components/ui/ProgressBar";
import { formatCurrency } from "@/lib/format";
import type { DashboardBudgetGroup } from "@/lib/dashboard-budget-groups";

const STATUS_TONE: Record<string, ProgressBarTone> = {
  over: "danger",
  "at-risk": "warning",
  "on-track": "success",
};

function currentMonthMarkerPercent(month?: string, today?: string): number | null {
  if (!month || today?.slice(0, 7) !== month) return null;
  const [yearStr, monthStr, dayStr] = today.split("-");
  const year = Number(yearStr);
  const monthIndex = Number(monthStr);
  const day = Number(dayStr);
  if (!Number.isInteger(year) || !Number.isInteger(monthIndex) || !Number.isInteger(day)) {
    return null;
  }
  const daysInMonth = new Date(Date.UTC(year, monthIndex, 0)).getUTCDate();
  if (daysInMonth <= 0) return null;
  return Math.max(0, Math.min(100, Math.round((day / daysInMonth) * 100)));
}

export default function BudgetWidget({
  groups,
  envelopes = [],
  currency,
  month,
  today,
  error = null,
}: Readonly<{
  groups: DashboardBudgetGroup[];
  envelopes?: BudgetEnvelope[];
  currency: string;
  month?: string;
  today?: string;
  error?: string | null;
}>) {
  const [expenses, setExpenses] = useState(false);
  const showExpenses = expenses && envelopes.length > 0;
  const rows = showExpenses ? envelopes.map(item => ({
    key: item.category,
    label: item.category,
    monthlyLimit: item.effectiveLimit,
    spent: item.spent,
    remaining: item.remaining,
    status: item.status,
  })) : groups;
  const totalSpent = groups.reduce((sum, group) => sum + group.spent, 0);
  const markerPercent = currentMonthMarkerPercent(month, today);

  return (
    <WidgetShell
      title="Budget" href="/budget"
      value={groups.length > 0 ? `${formatCurrency(totalSpent, currency)} spent` : undefined}
      error={error}
      empty={
        groups.length === 0
          ? "No budgets set. Add one to track planned against actual."
          : null
      }
      action={<ButtonLink href="/budget" variant="ghost" size="sm">Open Budget</ButtonLink>}
    >
      {envelopes.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-1">
          {(["Summary", "Expenses"] as const).map(label => (
            <button key={label} type="button" aria-pressed={showExpenses === (label === "Expenses")}
              className="min-h-11 rounded-full px-4 text-sm font-medium hover:bg-panel-hover aria-pressed:bg-panel-2"
              onClick={() => { setExpenses(label === "Expenses"); }}>{label}</button>
          ))}
        </div>
      )}
      {showExpenses && <p className="mb-3 text-xs text-muted">Category limits include rollover.</p>}
      <ul className={showExpenses ? "max-h-96 divide-y divide-panel-border overflow-y-auto" : "divide-y divide-panel-border"}>
        {rows.map((group) => {
          let pct = 0;
          if (group.monthlyLimit > 0) {
            pct = Math.min(100, Math.round((group.spent / group.monthlyLimit) * 100));
          } else if (group.spent > 0) {
            pct = 100;
          }
          return (
            <li key={group.key} className="py-4 first:pt-0 last:pb-0">
              <div className="flex justify-between gap-3 text-base">
                <span className="truncate">{group.label}</span>
                <span className="tabular-nums text-muted" data-money>
                  {formatCurrency(group.monthlyLimit, currency)} planned
                </span>
              </div>
              <ProgressBar
                className="mt-3"
                size="md"
                percent={pct}
                tone={STATUS_TONE[group.status] ?? "accent"}
                markerPercent={markerPercent}
                label={`${group.label}: ${pct}% of budget used, ${group.status}`}
              />
              <div className="mt-2 flex justify-between gap-3 text-sm">
                <span data-money>{formatCurrency(group.spent, currency)} spent</span>
                <span data-money className={group.spent > group.monthlyLimit ? "text-danger" : "text-success"}>{formatCurrency(group.remaining, currency)} remaining</span>
              </div>
            </li>
          );
        })}
      </ul>
    </WidgetShell>
  );
}
