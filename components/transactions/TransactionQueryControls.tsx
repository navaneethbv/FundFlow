"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import PopoverBackdrop from "@/components/ui/PopoverBackdrop";
import Select from "@/components/ui/Select";
import LedgerMetadataControls from "@/components/transactions/LedgerMetadataControls";
import { Calendar, ChevronDown, Search, X } from "@/components/ui/icons";
import { formatMonth, titleCase } from "@/lib/format";
import {
  hasActiveLedgerFilters,
  CLEAR_LEDGER_FILTERS,
  normalizeLedgerAmount,
  ledgerDateRangeError,
  ledgerHref,
  type LedgerFilters,
  type LedgerQueryEntry,
  type LedgerQueryPatch,
} from "@/lib/ledger-query";
import type { DateShortcut } from "@/lib/report-explorer";
import type { LedgerFilterOptions } from "@/lib/ledger-projection";

type OpenPanel = "date" | "filters" | null;
type FilterChip = { key: keyof LedgerFilters; label: string; removeLabel: string };

const triggerClasses =
  "inline-flex min-h-11 pointer-fine:min-h-9 items-center gap-2 rounded-field border border-panel-border bg-panel px-4 text-sm font-medium text-foreground shadow-sm transition-colors hover:border-accent/40 focus-visible:outline-2";

function filterCount(filters: LedgerFilters): number {
  return [
    filters.accountId,
    filters.category,
    filters.sub,
    filters.merchant,
    filters.flow,
    filters.accountType,
    filters.minAmount,
    filters.maxAmount,
    filters.status,
    filters.tag, filters.tagState, filters.note, filters.cleared, filters.source, filters.receipt, filters.split,
  ].filter(Boolean).length;
}

function dateFilterChips(committed: LedgerFilters): FilterChip[] {
  return [
    (committed.start || committed.end) && { key: "start", label: `${committed.start || "Start"} to ${committed.end || "End"}`, removeLabel: "Remove custom date range filter" },
    committed.month && {
      key: "month",
      label: formatMonth(committed.month),
      removeLabel: `Remove date filter ${formatMonth(committed.month)}`,
    },
    committed.day && { key: "day", label: committed.day, removeLabel: `Remove day filter ${committed.day}` },
    committed.year && { key: "year", label: committed.year, removeLabel: `Remove year filter ${committed.year}` },
  ].filter((chip): chip is FilterChip => Boolean(chip));
}

function amountAndStatusChips(committed: LedgerFilters): FilterChip[] {
  return [
    committed.minAmount && { key: "minAmount", label: `Amount at least ${committed.minAmount}`, removeLabel: "Remove minimum amount filter" },
    committed.maxAmount && { key: "maxAmount", label: `Amount at most ${committed.maxAmount}`, removeLabel: "Remove maximum amount filter" },
    committed.status && { key: "status", label: committed.status === "pending" ? "Pending" : "Posted", removeLabel: "Remove posting status filter" },
  ].filter((chip): chip is FilterChip => Boolean(chip));
}

function metadataChips(committed: LedgerFilters): FilterChip[] {
  return [
    committed.tag && { key: "tag", label: `Tag: ${committed.tag}`, removeLabel: "Remove tag filter" },
    committed.tagState && { key: "tagState", label: titleCase(committed.tagState), removeLabel: "Remove tag status filter" },
    committed.note && { key: "note", label: `Note: ${committed.note}`, removeLabel: "Remove note filter" },
    committed.cleared && { key: "cleared", label: titleCase(committed.cleared), removeLabel: "Remove cleared status filter" },
    committed.source && { key: "source", label: committed.source === "plaid" ? "Bank synced" : titleCase(committed.source), removeLabel: "Remove source filter" },
    committed.receipt && { key: "receipt", label: `Receipt: ${committed.receipt}`, removeLabel: "Remove receipt filter" },
    committed.split && { key: "split", label: titleCase(committed.split), removeLabel: "Remove split filter" },
  ].filter((chip): chip is FilterChip => Boolean(chip));
}

function filterChips(committed: LedgerFilters, options: LedgerFilterOptions) {
  const accountLabel = options.accounts.find((option) => option.value === committed.accountId)?.label;
  const subLabel = committed.sub
    ? Object.values(options.subcategoriesByCategory)
        .flat()
        .find((option) => option.value === committed.sub)?.label
    : undefined;
  const chips: FilterChip[] = [
    committed.q && { key: "q", label: `Search: ${committed.q}`, removeLabel: `Remove search filter ${committed.q}` },
    ...dateFilterChips(committed),
    ...amountAndStatusChips(committed),
    ...metadataChips(committed),
    committed.accountId && {
      key: "accountId",
      label: accountLabel ?? "Account",
      removeLabel: `Remove account filter ${accountLabel ?? "Account"}`,
    },
    committed.category && {
      key: "category",
      label: titleCase(committed.category),
      removeLabel: `Remove category filter ${titleCase(committed.category)}`,
    },
    committed.sub && {
      key: "sub",
      label: subLabel ?? titleCase(committed.sub),
      removeLabel: `Remove subcategory filter ${subLabel ?? titleCase(committed.sub)}`,
    },
    committed.merchant && {
      key: "merchant",
      label: committed.merchant,
      removeLabel: `Remove merchant filter ${committed.merchant}`,
    },
    committed.flow && {
      key: "flow",
      label: committed.flow === "in" ? "Money in" : "Money out",
      removeLabel: `Remove ${committed.flow === "in" ? "money in" : "money out"} filter`,
    },
    committed.accountType && {
      key: "accountType",
      label: titleCase(committed.accountType),
      removeLabel: `Remove account type filter ${titleCase(committed.accountType)}`,
    },
  ].filter((chip): chip is FilterChip => Boolean(chip));

  return chips;
}

function ReviewViews({ current, count, pending, navigate }: Readonly<{
  current: LedgerFilters["review"];
  count?: number | null;
  pending: boolean;
  navigate: (patch: LedgerQueryPatch, action: string) => void;
}>) {
  const views = [
    { value: "all", id: "all", label: "All" },
    { value: "needs_review", id: "needs-review", label: "Needs review" },
    { value: "reviewed", id: "reviewed", label: "Reviewed" },
  ] as const;
  const suffix = count === 1 ? "" : "s";
  const summary = count === 0 ? "You're all caught up across all accounts." : `${count?.toLocaleString()} transaction${suffix} need review across all dates and accounts.`;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-panel-border pb-3">
      <nav aria-label="Transaction review views" className="inline-flex rounded-field border border-panel-border bg-panel-2 p-1 text-xs font-medium shadow-sm">
        {views.map((view) => (
          <button key={view.value} type="button" id={`review-view-${view.id}`} aria-current={current === view.value ? "page" : undefined}
            disabled={pending} onClick={() => navigate({ review: view.value === "all" ? null : view.value }, `view-${view.id}`)}
            className={`rounded-field px-3 py-1.5 transition-colors ${current === view.value ? "bg-panel text-foreground shadow-sm" : "text-muted hover:text-foreground"}`}>
            {view.label}
          </button>
        ))}
      </nav>
      {typeof count === "number" && <p className="text-xs text-muted" aria-label="Global review queue count">{summary}</p>}
    </div>
  );
}

function dateFilterLabel(filters: LedgerFilters, shortcuts: DateShortcut[]): string {
  const active = shortcuts.find(range => range.start === filters.start && range.end === filters.end);
  if (active) return `Date: ${active.label}`;
  if (filters.start || filters.end) return "Date: Custom range";
  return filters.month ? `Date: ${formatMonth(filters.month)}` : "Date";
}

function QuickDates({ shortcuts, apply }: Readonly<{
  shortcuts: DateShortcut[];
  apply: (shortcut: DateShortcut) => void;
}>) {
  return (
    <div role="group" aria-label="Quick dates" className="grid grid-cols-2 gap-1">
      {shortcuts.map(shortcut => (
        <Button key={shortcut.label} type="button" size="sm" variant="secondary"
          onClick={() => { apply(shortcut); }}>
          {shortcut.label}
        </Button>
      ))}
    </div>
  );
}

export default function TransactionQueryControls({
  shortcuts = [],
  committed,
  entries,
  options,
  reviewEnabled = false,
  parityEnabled = false,
  detailsEnabled = false,
  needsReviewGlobalCount,
}: Readonly<{
  shortcuts?: DateShortcut[];
  committed: LedgerFilters;
  entries: LedgerQueryEntry[];
  options: LedgerFilterOptions;
  reviewEnabled?: boolean;
  parityEnabled?: boolean;
  detailsEnabled?: boolean;
  needsReviewGlobalCount?: number | null;
}>) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [open, setOpen] = useState<OpenPanel>(null);
  const [search, setSearch] = useState(committed.q);
  const [monthDraft, setMonthDraft] = useState(committed.month);
  const [rangeDraft, setRangeDraft] = useState({ start: committed.start ?? "", end: committed.end ?? "" });
  const [dateError, setDateError] = useState("");
  const [filterDraft, setFilterDraft] = useState(committed);
  const [filterError, setFilterError] = useState<string | null>(null);
  const dateTriggerRef = useRef<HTMLButtonElement>(null);
  const filtersTriggerRef = useRef<HTMLButtonElement>(null);
  const datePanelRef = useRef<HTMLDialogElement>(null);
  const filtersPanelRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!open) return;
    const panel = open === "date" ? datePanelRef.current : filtersPanelRef.current;
    const firstControl = panel?.querySelector<HTMLElement>('input, select, [aria-label="Quick dates"] button');
    firstControl?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      const trigger = open === "date" ? dateTriggerRef.current : filtersTriggerRef.current;
      setOpen(null);
      trigger?.focus();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  function navigate(patch: LedgerQueryPatch, action: string) {
    setPendingAction(action);
    startTransition(() => {
      router.push(ledgerHref(entries, patch), { scroll: false });
    });
  }

  function close(panel: Exclude<OpenPanel, null>) {
    setOpen(null);
    const trigger = panel === "date" ? dateTriggerRef.current : filtersTriggerRef.current;
    trigger?.focus();
  }

  function openDate() {
    setMonthDraft(committed.month);
    setRangeDraft({ start: committed.start ?? "", end: committed.end ?? "" });
    setDateError(ledgerDateRangeError(committed.start ?? "", committed.end ?? ""));
    setOpen((current) => (current === "date" ? null : "date"));
  }

  function openFilters() {
    setFilterDraft(committed);
    setFilterError(null);
    setOpen((current) => (current === "filters" ? null : "filters"));
  }

  function applyFilters() {
    const min = filterDraft.minAmount ?? "";
    const max = filterDraft.maxAmount ?? "";
    if ((min && !normalizeLedgerAmount(min)) || (max && !normalizeLedgerAmount(max))) {
      setFilterError("Enter non-negative amounts with at most two decimal places.");
      return;
    }
    if (min && max && Number(min) > Number(max)) {
      setFilterError("Minimum amount cannot exceed maximum amount.");
      return;
    }
    navigate(
      {
        accountId: filterDraft.accountId,
        category: filterDraft.category,
        sub: filterDraft.category ? filterDraft.sub : null,
        merchant: filterDraft.merchant,
        flow: filterDraft.flow,
        accountType: filterDraft.accountType,
        minAmount: min,
        maxAmount: max,
        status: filterDraft.status,
        tag: filterDraft.tag, tagState: filterDraft.tagState, note: filterDraft.note,
        cleared: detailsEnabled ? filterDraft.cleared : null,
        source: parityEnabled ? filterDraft.source : null,
        receipt: parityEnabled ? filterDraft.receipt : null, split: filterDraft.split,
      },
      "filters",
    );
    setOpen(null);
  }

  const categorySubcategories = filterDraft.category
    ? (options.subcategoriesByCategory[filterDraft.category] ?? [])
    : [];
  const activeFilters = filterCount(committed);
  const chips = filterChips(committed, options);

  function removeChip(key: keyof LedgerFilters) {
    const patch: LedgerQueryPatch = { [key]: null };
    if (key === "category") patch.sub = null;
    if (key === "start") patch.end = null;
    navigate(patch, `remove-${key}`);
  }


  return (
    <div className="space-y-3">
      {reviewEnabled && (
        <ReviewViews current={committed.review} count={needsReviewGlobalCount} pending={isPending} navigate={navigate} />
      )}

      <div className="flex flex-wrap items-center gap-2">
        <form
          className="flex min-w-64 flex-1 items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            navigate({ q: search.trim() || null }, "search");
          }}
        >
          <div className="relative flex-1">
            <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              type="search"
              aria-label="Search transactions"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search transactions"
              className="pl-9"
            />
          </div>
          <Button type="submit" variant="secondary" loading={isPending && pendingAction === "search"}>
            Search
          </Button>
        </form>

        <div className="relative">
          {open === "date" && <PopoverBackdrop onClose={() => close("date")} />}
          <button
            ref={dateTriggerRef}
            type="button"
            aria-haspopup="dialog"
            aria-expanded={open === "date"}
            onClick={openDate}
            className={triggerClasses}
          >
            <Calendar aria-hidden className="h-4 w-4" />
            {dateFilterLabel(committed, shortcuts)}
            <ChevronDown aria-hidden className="h-4 w-4" />
          </button>
          {open === "date" && (
            <dialog open ref={datePanelRef} aria-label="Date filter" className="fixed inset-x-4 top-[10vh] z-40 mx-auto my-0 max-h-[80dvh] w-auto max-w-sm space-y-4 overflow-y-auto rounded-card border border-panel-border bg-panel p-4 text-foreground shadow-float">
              <QuickDates shortcuts={shortcuts} apply={({ start, end }) => {
                // Multi-month shortcuts must not be clipped to a calendar grid.
                navigate({ start, end, day: null, month: null, year: null, view: null }, "date");
                close("date");
              }} />
              <label className="block text-xs font-medium text-muted">
                Month
                <Input aria-label="Month" type="month" value={monthDraft} onChange={(event) => { setMonthDraft(event.target.value); setRangeDraft({ start: "", end: "" }); }} className="mt-1" />
              </label>
              <p className="text-xs text-muted">Choose a month or an inclusive date range.</p>
              <label className="block text-xs font-medium text-muted">Start date
                <Input aria-label="Start date" type="date" value={rangeDraft.start} onChange={event => { setMonthDraft(""); setRangeDraft(value => ({ ...value, start: event.target.value })); }} className="mt-1" />
              </label>
              <label className="block text-xs font-medium text-muted">End date
                <Input aria-label="End date" type="date" value={rangeDraft.end} onChange={event => { setMonthDraft(""); setRangeDraft(value => ({ ...value, end: event.target.value })); }} className="mt-1" />
              </label>
              {dateError && <p role="alert" className="text-sm text-danger">{dateError}</p>}
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="ghost" onClick={() => { navigate({ month: null, day: null, year: null, start: null, end: null }, "date"); setOpen(null); }}>Clear dates</Button>
                <Button variant="ghost" onClick={() => close("date")}>Cancel</Button>
                <Button
                  onClick={() => {
                    const error = ledgerDateRangeError(rangeDraft.start, rangeDraft.end);
                    if (error) { setDateError(error); return; }
                    navigate({ month: monthDraft, day: null, year: null, start: rangeDraft.start, end: rangeDraft.end }, "date");
                    setOpen(null);
                  }}
                  loading={isPending && pendingAction === "date"}
                >
                  Apply
                </Button>
              </div>
            </dialog>
          )}
        </div>

        <div className="relative">
          {open === "filters" && <PopoverBackdrop onClose={() => close("filters")} />}
          <button
            ref={filtersTriggerRef}
            type="button"
            aria-haspopup="dialog"
            aria-expanded={open === "filters"}
            onClick={openFilters}
            className={triggerClasses}
          >
            Filters{activeFilters > 0 ? ` (${activeFilters})` : ""}
            <ChevronDown aria-hidden className="h-4 w-4" />
          </button>
          {open === "filters" && (
            <dialog open ref={filtersPanelRef} aria-label="Transaction filters" className="fixed inset-x-4 top-[15vh] z-40 m-0 max-h-[70vh] w-auto space-y-4 overflow-y-auto rounded-card border border-panel-border bg-panel p-4 text-foreground shadow-float sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96">
              <div className="grid gap-3 sm:grid-cols-2">
                <LedgerMetadataControls draft={filterDraft} update={patch => setFilterDraft(value => ({ ...value, ...patch }))} parityEnabled={parityEnabled} detailsEnabled={detailsEnabled} />
                <label className="text-xs font-medium text-muted">
                  Account
                  <Select aria-label="Account" value={filterDraft.accountId} onChange={(event) => setFilterDraft((value) => ({ ...value, accountId: event.target.value }))} className="mt-1">
                    <option value="">All accounts</option>
                    {options.accounts.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </Select>
                </label>
                <label className="text-xs font-medium text-muted">
                  Minimum amount
                  <Input aria-label="Minimum amount" type="number" min="0" step="0.01" inputMode="decimal" value={filterDraft.minAmount ?? ""} onChange={(event) => setFilterDraft((value) => ({ ...value, minAmount: event.target.value }))} className="mt-1" />
                </label>
                <label className="text-xs font-medium text-muted">
                  Maximum amount
                  <Input aria-label="Maximum amount" type="number" min="0" step="0.01" inputMode="decimal" value={filterDraft.maxAmount ?? ""} onChange={(event) => setFilterDraft((value) => ({ ...value, maxAmount: event.target.value }))} className="mt-1" />
                </label>
                <label className="text-xs font-medium text-muted">
                  Posting status
                  <Select aria-label="Posting status" value={filterDraft.status ?? ""} onChange={(event) => setFilterDraft((value) => ({ ...value, status: event.target.value as LedgerFilters["status"] }))} className="mt-1">
                    <option value="">Pending and posted</option>
                    <option value="pending">Pending</option>
                    <option value="posted">Posted</option>
                  </Select>
                </label>
                <label className="text-xs font-medium text-muted">
                  Category
                  <Select aria-label="Category" value={filterDraft.category} onChange={(event) => setFilterDraft((value) => ({ ...value, category: event.target.value, sub: "" }))} className="mt-1">
                    <option value="">All categories</option>
                    {options.categories.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </Select>
                </label>
                <label className="text-xs font-medium text-muted">
                  Subcategory
                  <Select aria-label="Subcategory" disabled={!filterDraft.category} value={filterDraft.sub} onChange={(event) => setFilterDraft((value) => ({ ...value, sub: event.target.value }))} className="mt-1">
                    <option value="">All subcategories</option>
                    {categorySubcategories.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </Select>
                </label>
                <label className="text-xs font-medium text-muted">
                  Merchant
                  <Input aria-label="Merchant" list="transaction-merchant-options" value={filterDraft.merchant} onChange={(event) => setFilterDraft((value) => ({ ...value, merchant: event.target.value }))} className="mt-1" placeholder="Any merchant" />
                  <datalist id="transaction-merchant-options">
                    {options.merchants.map((option) => <option key={option} value={option} />)}
                  </datalist>
                </label>
                <label className="text-xs font-medium text-muted">
                  Money direction
                  <Select aria-label="Money direction" value={filterDraft.flow} onChange={(event) => setFilterDraft((value) => ({ ...value, flow: event.target.value as LedgerFilters["flow"] }))} className="mt-1">
                    <option value="">Money in and out</option>
                    <option value="in">Money in</option>
                    <option value="out">Money out</option>
                  </Select>
                </label>
                <label className="text-xs font-medium text-muted">
                  Account type
                  <Select aria-label="Account type" value={filterDraft.accountType} onChange={(event) => setFilterDraft((value) => ({ ...value, accountType: event.target.value as LedgerFilters["accountType"] }))} className="mt-1">
                    <option value="">All account types</option>
                    <option value="depository">Depository</option>
                    <option value="credit">Credit</option>
                  </Select>
                </label>
              </div>
              <p className="text-xs text-muted">Amounts match money in or out, in each transaction&apos;s original currency. Use Account to limit the currency.</p>
              {filterError && <p role="alert" className="text-sm text-danger">{filterError}</p>}
              <div className="flex justify-end gap-2">
                <Button variant="ghost" onClick={() => close("filters")}>Cancel</Button>
                <Button onClick={applyFilters} loading={isPending && pendingAction === "filters"}>Apply</Button>
              </div>
            </dialog>
          )}
        </div>
      </div>

      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2" aria-label="Applied filters">
          {chips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              aria-label={chip.removeLabel}
              disabled={isPending}
              onClick={() => removeChip(chip.key)}
              className="inline-flex min-h-11 max-w-full items-center gap-1.5 break-words rounded-field border border-panel-border bg-panel-2 px-3 text-xs font-medium text-foreground hover:border-accent/40 focus-visible:outline-2 disabled:opacity-50"
            >
              <span className="min-w-0 break-words">{chip.label}</span>
              <X aria-hidden className="h-3.5 w-3.5" />
            </button>
          ))}
          {hasActiveLedgerFilters(committed) && (
            <Button variant="ghost" onClick={() => navigate(CLEAR_LEDGER_FILTERS, "clear")} loading={isPending && pendingAction === "clear"}>
              Clear filters
            </Button>
          )}
        </div>
      )}
      {isPending && <output className="sr-only">Updating transactions</output>}
    </div>
  );
}
