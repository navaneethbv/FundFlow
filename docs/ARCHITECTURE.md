# FundFlow architecture

What this repository contains: the request path, a curated catalogue of key
modules in `lib/`, and the subsystem invariants in full.
The catalogue is intentionally selective; use the source tree and graphify for
the complete module inventory.

`CLAUDE.md` holds the short version, which is the set of rules to follow while
working. This file is the reference behind those rules.
Read the relevant section here before changing a subsystem it covers.

## Dashboard and transaction presentation

Dashboard account/month selectors use server-authored URLs and preserve the
existing household, institution and drill filters. Card view selections are local
component state; they do not mutate profile preferences. Secondary dashboard and
ledger workflows remain reachable through native disclosures.

`DetailPane` uses the shared dialog focus/scroll-lock hooks and a portal for its
right-side modal, including annotation-only editors. Feature-gated API capabilities
remain gated independently. `LedgerSummary` labels its paginated scope explicitly;
it does not turn visible rows into full-period or mixed-currency financial totals.

## Budget, savings, and debt scenarios

`lib/budget-explorer.ts` filters/sorts visible monthly rows without changing section or full-budget totals. `BudgetExplorer` integrates with the existing monthly tables and previews transfers between distinct editable expense envelopes without writes. Pace requires complete, fresh, known-currency data for the viewer's current month; the page passes `resolveViewerToday` explicitly.

`lib/goal-scenarios.ts` models the existing USD save-up goals with integer cents and calendar date keys. Weekly/biweekly dates advance by 7/14 days; monthly dates preserve the original day, clamped to month end. `GoalScenarioPlanner` supports a lump sum, cadence, skipped contributions, milestones, and deadline funding. The horizon is 600 scheduled dates, including up to 120 skipped contributions. Each amount is capped at one billion. Legacy and v2 goals normalize at the server page; goal/source changes reset the scenario.

`lib/debt-scenarios.ts` reuses `buildPayoffSchedule` in `lib/debt.ts` for lump sums, assumption overrides, integer-cent target-payment solving, and a payment ladder. The shared engine preserves the existing payoff-plan return shape, keeps the monthly payment budget after accounts clear, and permits first-month negative amortization when the plan can still clear later. Simulations stop at 600 months or unsafe cent precision. Scenario forms support at most 100 accounts and compute on Apply. Minimums and APRs are disclosed estimates; missing-APR loans remain excluded until supplied.

`lib/debt-data.ts` retains and validates account currency before planning. The selected known currency scopes balances, plans, account details, and scenario input; unknown currencies are disclosed and excluded. No exchange rate conversion is implied.

All scenario edits are ephemeral component state: no storage, URL, database, or network writes. Financial inputs and results honor privacy blur. `components/ui/ScrollableRegion.tsx` adds a keyboard stop only while a labeled region overflows, including report and debt tables.

## Request path

```mermaid
flowchart TB
    browser["<b>Browser</b><br/>React · publishable key only · RLS-bound"]

    subgraph trust ["Trust boundary"]
        direction TB
        proxy["<b>proxy.ts</b><br/>session refresh via getUser · CSP nonce<br/>security headers · page-auth redirects"]
        routes["<b>app/api/* route handlers</b>"]
        proxy --> routes
    end

    auth["<b>Supabase Auth</b><br/>email + TOTP"]
    db[("<b>Supabase Postgres</b><br/>RLS on all user tables")]
    plaid["<b>Plaid API</b><br/>server-only client, lib/plaid.ts<br/>link-token · exchange · transactions/sync<br/>recurring · webhook verification"]

    browser -- "HttpOnly cookie session" --> proxy
    routes --> auth
    routes --> db
    routes --> plaid

    classDef zone fill:transparent,stroke:#ff6b2e,stroke-width:2px,stroke-dasharray:6 4
    class trust zone
```

## Data quality and spending guidance (default off)

- `balance-quality.ts` derives disclosed review signals from same-currency observations within seven days.
  `balance-quality-data.ts` records frozen owner-scoped context after daily snapshots through service-only RPCs.
  Decisions preserve raw values and use snapshot/review locks plus version checks; cookie-bound queue reads stay owner-only.
  `balance-quality-history.ts` overlays an explicitly stale anchor only while the raw observation still matches.
- `/settings/connections` consolidates the existing institution observability model without new provider calls.
  Provider accounts not shared with FundFlow have an unknown count; manual accounts without a connection are counted separately.
- `account_balance_snapshots.provenance` records observed, manual, or estimated account values.
  Legacy NULL values derive from account source without a data rewrite.
  A protected estimate RPC cannot overwrite observed or manual history, and future asset work must use that writer.
  Accounts history uses text sources, dashed estimate segments, hollow points, and a table twin.
- `payday_settings` is owner-authored configuration with session-revocation and MFA RLS gates.
  Its session-only POST/DELETE route validates, rate limits, invalidates cached guidance, and audits without financial payloads.
  Detected income is a suggestion until the user confirms cadence, next date, and expected USD take-home pay.
- `paycheck-planner.ts` allocates integer cents across three pay periods and an optional cash bridge.
  Earlier paychecks reserve future funding gaps; unknown bridge cash stays unknown.
  The USD-only loader excludes transfer streams and recurring card purchases, uses reported card statements instead, and refuses truncated input sets.
  Statement settlement is not tracked; the page discloses this limitation.
- `budget-allowance.ts` paces monthly expense budgets including rollover against canonical net spending, including unbudgeted spending and refunds.
  It never replaces cash safe-to-spend or subtracts bills a second time.
  It is unavailable for historical months, account/institution filters, or non-USD account sets.

Flags: `balanceQualityReview`, `connectionHealth`, `historyProvenance`, `paycheckPlanner`, `paydaySettings`, and `budgetDailyAllowance`.
All but `budgetDailyAllowance` default off; new pages and handlers return 404 when disabled, and background processing skips the new work.
The planner needs confirmed payday settings to produce a plan, and the connection page reads balance reviews only when that separate flag is enabled.

## Collections, budgets, and manual assets (default off)

Group 7 is defined in [its contract and checklist](superpowers/archive/specs/2026-10-03-budgets-collections-assets.md).
Collections use the canonical financial projection so splits, classification, exclusions, and linked refunds agree with the ledger.
Their optional budgets are user-authored configuration in `transaction_collections`; RLS includes owner, session-revocation, and MFA checks.
Budget moves are atomic, owner-scoped service writes with `budget_moves` history.
The setup wizard reuses the existing budget-save contract, and over-allocation compares planned spending and contributions against planned income.

Manual assets retain the entered gross valuation in `manual_assets` and dated `manual_account_values` history.
The ordinary manual-account balance holds the entered owned share for compatibility when flags are off.
Growth estimates never change entered values, and account-history estimates use the existing protected writer.
`manual_account_balances` is a security-invoker view of the latest owned valuation, with explicit Estimate labels.
Accounts, dashboard net worth, forecasting, and account CSV exports read that view when the asset feature dependencies are enabled.
Valuation saves serialize on the account row and compare versions; legacy balance updates cannot bypass valuation history.
Daily account snapshots materialize growth through the viewer date before capturing ordinary balances, keeping estimated assets out of the manual snapshot writer.
The new histories and configuration are included in takeout/backup; generic in-app restore skips them pending a validated restore path.
All but `budgetOverAllocation` default off; typed assets require `typedManualAssets`, `assetOwnership`, and `historyProvenance` together.

## Key modules in `lib/`

- `ledger-query.ts` validates custom date ranges and review metadata filters and preserves them in saved-view URLs.
  `ledger-metadata.ts` reads annotations, receipt links, and splits in owner-scoped batches, then filters the bounded projected scope before sorting, counts, pagination, and calendar grouping.
  Incomplete metadata fails closed; negative matches never infer absence from a failed read.
- `report-explorer.ts` owns calendar-aware report presets, adjacent/reference ranges, and projected filter facets.
  `reports-data.ts` preserves the unfiltered dimension facets from the same bounded canonical read; no second transaction scan is needed for selectors.
  Manual-account labels use bounded, scope-aware lookups separate from currency/rule projection, including saved selections with no current-period rows.
  `report-view.ts` partitions current/reference rows by currency and withholds comparisons on missing currency or truncation.
  `report-analysis.ts` computes signed category variance and elapsed-day spending habits from canonical flow; future days never count as no-spend days.
  Optional report comparison, interval, and currency settings round-trip through existing saved-report JSON without a migration.
  Reports print styles are route-scoped and preserve warnings, context, pagination scope, and privacy blur.

- `request-body.ts` bounds actual incoming bytes before JSON or multipart parsing and returns 413 for oversized envelopes.
  AI questions and active image/CSV uploads use it with endpoint-specific limits documented in the [September 26 review](reviews/2026-09-26-security-ui-memory.md).
- `dashboard-cache.ts` retains at most 32 scopes per process with least-recently-used eviction and activity-driven expiration.
  JSON tuple keys distinguish missing filters from literal values and preserve user isolation.
- `crypto.ts` — AES-256-GCM for Plaid access tokens at rest (key:
  `PLAID_TOKEN_ENC_KEY`, 32 bytes base64). Rotation: decryption falls back to
  `PLAID_TOKEN_ENC_KEY_PREVIOUS` (`decryptSecretDetailed` reports which key
  worked); the daily sync re-encrypts fallback-decrypted tokens. Also
  `safeEqual` for constant-time secret comparison (cron auth, webhook hash).
- `session-revocation.ts` / `step-up.ts` — session revocation enforcement via
  database lookup of active session ids; step-up verification and MFA assurance
  levels protecting sensitive settings and actions.
- `passkeys.ts` / `api-tokens.ts` — WebAuthn registration/verification and
  scoped API token lifecycle management.
- `rules-engine.ts` — rule matching and execution engine for transaction
  categorization, tagging, and renaming.
- `rule-conditions.ts`, `compound-rule-service.ts`, and `rule-run-history.ts` —
  bounded AND/OR rule evaluation, service-only atomic effect materialization,
  and owner-scoped run/provenance journals. The compound rule migration keeps
  provider facts and user annotations separate from rule effects; all new
  entry points are default-off feature flags.
- `insight-generators.ts` and `insight-generation.ts` — twelve explained,
  canonical USD-only insight signals with explicit per-type opt-in and an
  in-app notification journal. They do not widen push, email, or AI payloads.
- `rule-ledger.ts` — bounded annotation reads that attach rule effects to the
  projected ledger only when compound rules are enabled.
- `ai-gate.ts` — opt-in gate and token budgeting for in-app AI surfaces.
- `backup.ts` / `user-data.ts` — encrypted user data export, packaging, and
  registry of user-owned tables (`USER_DATA_TABLES`).
- `plaid-service.ts` — item storage (encrypt/decrypt), account upserts, cursor,
  `decryptItemTokenAndUpgrade` (rotation), `getItemByPlaidItemId` (webhooks).
- `sync.ts` — idempotent `/transactions/sync`: upsert on unique
  `plaid_transaction_id`; the cursor is persisted only after a fully successful
  run, so re-runs re-apply pages without duplicates. Each item sync records a
  `sync_jobs` row (running → done/failed with the Plaid `error_code`); the
  dashboard's stale-data banner reads the newest `done` job.
- `origin.ts` — pure `isCrossOrigin`; `proxy.ts` 403s mutating `/api` requests
  with a mismatched Origin header (absent Origin passes — non-browser callers).
- `chart-utils.ts` — pure chart geometry (ticks, paths, donut arcs, tail-fold);
  unit-tested. `components/charts/` are **server-rendered SVG** (no chart
  library, no client JS, CSP-safe) driven by the `--viz-*` tokens in
  `app/globals.css`. Rules: fixed slot order, never a 8th+ hue (fold into
  "Other" via `foldTail`), legend for ≥2 series, every chart ships a table twin
  or direct labels, text never wears series color.
  `scripts/validate_palette.js` gates two independent properties and both must
  stay green: pairwise CVD separation *and* WCAG non-text contrast against each
  theme's `--panel`. **Re-step with the validator, never by eye, and never
  extend its exception list to make a re-step pass.** The measurements behind
  all of this, and why seven slots is a ceiling rather than a preference, are
  in `docs/PALETTE.md`; read it before touching the palette.
- `themes.ts` — the ten light and ten dark colour palettes (UI chrome only),
  the one source of truth for the CSS the root layout injects, the Settings →
  Display swatches, and `tests/unit/themes.test.ts`. The mode (`data-theme`)
  still chooses light or dark; `data-palette-light` / `data-palette-dark` on
  `<html>` choose each mode's palette, applied pre-paint from localStorage and
  reconciled with `profiles.display_prefs` by `DisplayPrefsApplier`, so the
  choice follows the user across devices. A palette may change background,
  panels, borders and the accent family only, **never** a `--viz-*` slot or a
  success/danger/warning token. The test holds every palette to the contrast
  the default already clears: AA for text and button labels (both gradient
  stops), and no chart slot weaker against its panel than on the default.
  Add a palette there, never as hand-written CSS.
- `dashboard-widgets.ts` — Phase 8 widget registry and prefs. Layout lives in
  the existing client-writable `profiles.dashboard_prefs` JSON (no migration),
  shared with `sidebarCollapsed` and the legacy hide flags — so every writer
  read-merge-writes rather than overwriting the column. `normalizeWidgetPrefs`
  is deliberately total: it takes `unknown` and always returns a usable layout,
  appending any widget missing from a stored order so a new one is never hidden
  from users who saved a layout before it existed. `computeCumulativeSpendByDay`
  (in `dashboard.ts`) returns **null, never zero**, for a day not yet reached
  and for a day past a shorter previous month's end — a zero there draws a line
  along the floor that reads as "spent nothing". The chart's table twin
  forward-fills; the plotted line stops.
- `export.ts` — the privacy-safe export contract (date/merchant/amount/
  category), shared by `/api/export/csv` and `/api/export/json`;
  `/api/export/report` serves the weekly PDF on demand, and
  `/api/export/report-csv` the Reports page's filtered row set (`isExportAllowed`
  is the shared `ai_export_enabled` gate for exports that build their own rows).
  `/api/export/tax` is the yearly tax export: canonical-projection rows for one
  calendar year filtered by the curated tag→line-item map in `tax-categories.ts`
  and grouped by `tax-export.ts`, with `toTaxCsv` for the detail block.
- `restore.ts` — the restore half of the backup system: `buildRestorePlan`
  validates a decrypted archive against the `USER_DATA_TABLES` registry
  (unknown sections reported, missing ones listed), `executeRestore` writes
  user-scope tables all-or-nothing per table in foreign-key order. Backups
  carry natural keys (ids, `plaid_transaction_id`) via the spec's
  `restoreKeys` - takeout does not, keeping its no-identifiers contract - so
  `transactions` upserts onto itself and converges with the next sync.
  `accounts` and `manual_accounts` are foreign-key parents and are never
  delete-then-inserted either: deleting an account cascades to the very
  transactions the restore is about to write, so both upsert on their natural
  key (`plaid_account_id` and `id`). An account whose `plaid_items` row is gone
  cannot be reinserted at all - `plaid_item_id` is NOT NULL and `plaid_items`
  is deliberately unarchived because it holds the encrypted access token - so
  those rows are reported as skipped, never dropped in silence.
  Receipt images travel in the backup-only `receipt_assets` section as base64
  and are uploaded back into the `receipts` bucket; whatever the 8 MiB budget
  or a failed download left behind is listed in `receipt_assets_omitted` and
  counted in the restore result, so an archive always states its own
  completeness.
  The route is currently disabled by default while provider-synced account
  restoration is redesigned; see `docs/TODO.md` for the active constraint.
- `account-preferences.ts` - validates and persists account visibility and
  ordering through one authenticated JSONB merge RPC so sibling dashboard
  preferences are preserved.
- `annual.ts` - computes Year in Money from the bounded, date-ordered finance
  query and excludes future rows from current partial years.
- `use-dialog-focus.ts`, `use-popover-menu.ts`, and
  `components/ui/LinkPendingIndicator.tsx` - shared interaction primitives for
  focus management, popover semantics, and route-pending feedback.
- `scheduled-transactions.ts` / `scheduled-promotion.ts` — one-off
  future-dated entries: pure validation/projection helpers plus the cron-side
  idempotent promotion into the ledger (deterministic `scheduled-<id>`,
  ignore-conflicts upsert, status flip). A `"once"` recurrence frequency
  projects them into the forecast and bill calendar before they materialize.
- `reconcile.ts` — pure reconcile math (cleared/outstanding/difference with
  the asset/liability `direction` convention). Cleared flags live on
  `transaction_annotations.cleared_at`, never on synced rows.
- `merchant-logos.ts` — curated offline merchant brand icons (Simple Icons)
  rendered as brand-colored data URIs; unmatched merchants keep the
  deterministic initial disc.
- `sankey.ts` — pure Sankey geometry for `components/charts/SankeyChart.tsx`.
  Two invariants: one value→pixel scale is shared by every column (per-column
  scaling silently breaks flow conservation), and ribbon thickness is never
  floored even though node heights are — floor a ribbon and the ones arriving at
  a node sum to more than the node. `foldSankeyOverflow` caps a column and
  rewrites its edges; the chart's table twin keeps the unfolded detail.
  `sankeyCanvasHeight` sizes the canvas to the busiest column — a fixed height
  crushes every node toward `MIN_SANKEY_NODE_HEIGHT` and smears the labels
  while still rendering, so nothing announces the failure. In `SankeyChart`,
  color encodes the **spending group** and a category inherits its parent's
  hue; sources/hub label to the right and groups/categories to the left, since
  labelling both sides toward the middle is what made columns 2 and 3 collide.
- `reports.ts` — Phase 6 aggregation: `buildCashFlowSankeyData` (transfers
  excluded, so refunds and card payments cannot double-count; "Net Income" on a
  surplus, "Unfunded Spending" on a deficit, link values always non-negative),
  `summarizeTransactions` (totals come from `financeTotals`, which is what keeps
  Reports reconciling with Cash Flow), and the versioned saved-report filter
  schema — strict `parseReportFilters` for stored jsonb, forgiving
  `reportFiltersFromSearchParams` for URLs. `reports-data.ts` is the single
  loader the page and the CSV route share, so a download always matches the
  chart above it.
- `goals-v2.ts` — Phase 7 funded goals. A goal's progress has three sources
  (typed-in `saved_amount`, account allocations capped at the real balance, and
  the `goal_progress_events` ledger) and the failure mode is counting the same
  money twice — so **pay-down goals use the balance delta alone**, never the
  ledger on top. `validateAllocation` mirrors the `set_goal_allocation`
  database function's rules for a fast error message, but that function is the
  enforcement point: its rules are cross-row and it holds a row lock.
  `goalContributionsForMonth` feeds the Budget page, and reads only the event
  ledger — a balance moving is not a contribution.
  `goal-templates.ts` whitelists `image_slug` before it becomes a URL.
- `investments.ts` — Phase 9A holdings aggregation: `buildInvestmentsPage`
  groups active holdings into a fixed asset-class slot order (never a 7th+
  hue, same rule as the chart palette), computes weight/day-change/top-movers
  purely from already-fetched rows, and `normalizeManualHolding` validates a
  manual entry (quantity/price/as-of all required — a manual value never
  claims market freshness it doesn't have). `externalFlowsFromTransactions`
  flips Plaid's debit-positive sign onto "money added is positive" for
  `investment-performance.ts`. `portfolioExternalFlows` adds the accounts that
  join or leave the history, so linking a brokerage is never a return.
- `portfolio-targets.ts`, `investment-income.ts`, `retirement.ts` — pure
  calculators for rebalancing (whole cents), trailing income (USD only), and
  the retirement projection (today's money, after-inflation returns).
- `paged-query.ts` — `fetchAllRows`, for any read that can pass PostgREST's
  1,000-row response cap. A larger `.limit()` does not raise that cap.
- `investment-sync.ts` — item-scoped Plaid holdings and investment-transaction
  sync. Mark-and-sweep (deactivating a holding absent from a response) runs
  only after a full successful response, scoped to *that item's* own accounts
  — a user-wide account map would let one item's absent holdings deactivate
  another item's. `PRODUCT_NOT_READY`, a missing Investments product, and
  rate limiting are reported as distinct non-failure outcomes, never a broken
  connection. Investment sync writes `sync_jobs.job_type = 'investments'`
  (see the invariant below) and is isolated in its own try/catch from
  transaction sync in the daily cron — a broken Investments item must never
  make a bank sync look like it failed.
- `investment-performance.ts` — `computeTimeWeightedReturn`: a simplified
  per-sub-period Modified Dietz, chain-linked, that removes deposits and
  withdrawals so a balance chart can't be mistaken for market performance. A
  sub-period whose starting base is zero returns 0%, not an infinite result.
  `hasSufficientPerformanceData` (>=2 valuation points) is what a chart checks
  before it's allowed to say "Portfolio performance" instead of "Balance."
- `investment-provenance.ts`, `recorded-performance.ts`, and `xirr.ts` supply the disabled-by-default basis, tax-treatment, and matched owner-account performance panels.
  `portfolio-data.ts` uses owner filters, stable paging, and a hard read limit instead of silently aggregating a truncated population.
  XIRR is annualized Actual/365, with Newton from 10 percent and a documented bisection fallback; non-conventional flows disclose possible multiple roots.
  Unknown currency and ambiguous transfer/cash activity cannot generate a return.
  Tax buckets are classifications, not tax calculations; Forecasting reuses them only for included investment balances.
  `property-equity.ts` presents owned property value minus an existing liability and never mutates net-worth inputs.
  `/api/portfolio-annotations` authenticates, bounds, validates, rate-limits, audits, and calls the service-only `save_portfolio_annotation` RPC with explicit owner identity and monotonic compare-and-swap versions.
  The three annotation tables have owner/session/MFA read policies, no authenticated writes, and owner-composite foreign keys.
- `benchmark-provider.ts` — the `BenchmarkProvider` interface and a caching
  wrapper exist, but `UNAVAILABLE_BENCHMARK_PROVIDER` is the only
  implementation and nothing renders it. Do not wire a benchmark comparison
  into any page until a licensed market-data source is provisioned and its
  terms are documented — this is a legal exposure, not a missing feature.
- `forecasting.ts` — `computeWhatIfProjection` is the dashboard's What-if
  sandbox math (extracted out of `WhatIfPanel`'s own `useMemo`, behavior
  unchanged). `forecastNetWorth`'s three scenarios spread **additively**
  (+/-2 percentage points around the entered rate), not multiplicatively — a
  multiplicative spread inverts conservative/optimistic ordering the moment
  the entered rate goes negative. Every projection surface must say
  "projection," never "prediction" or a confidence level this module doesn't
  compute.
  `computeForecastStartingState` starts from the same balance sheet the
  net-worth view uses: it honours `include_in_net_worth` and the accounts
  page's `excludedNetWorthIds`, keeps an unreported balance as unknown rather
  than $0, and leaves out non-USD balances because the app has no FX rate.
  Each of those omissions is returned in `gaps` and shown on the page, so the
  projection never starts from a silently incomplete balance sheet.
  `computeForecastDefaults` counts only the outflow leg of a `LOAN_PAYMENTS`
  posting; the projection records both legs, so summing absolute values doubled
  every debt payment.
- `regex-safety.ts` preserves the existing merchant-rule pattern restrictions.
  `safeCompileRegex` executes accepted patterns through RE2JS, a non-backtracking engine that works in server and browser bundles.
  Shape checks alone do not guarantee safe native JavaScript matching: `.*a.*a.*!` took over a second on a 300-character description.
  Unsupported RE2 syntax is rejected rather than falling back to native matching.
- `advice.ts` / `advice-content.ts` — `ADVICE_LIBRARY` is reviewed education
  content, not user data; `ALLOWED_SOURCE_HOSTS` is an enforcement allowlist
  (a security-review test, not documentation) restricting sources to neutral
  federal-agency domains, never a specific fund/insurer/broker.
  `validateAdviceLibrary` is a content-review guard run as a test against the
  real library — it already caught two items whose own risk disclaimers
  tripped the prohibited-guarantee-language check. `buildAdviceView` treats a
  user's saved priority order as a decision (shown even if `relevantWhen` no
  longer matches), and intersects stored progress against an item's *current*
  task ids so a later content edit can't inflate a completion count.
- `manual-transaction.ts` — `normalizeManualTxn` validates a manual ledger
  entry and resolves its stored sign (debit positive, credit negative,
  matching Plaid's convention). Stored with `plaid_transaction_id =
  manual-<uuid>`, mirroring `import.ts`'s `import-<hash>` prefix convention —
  `lib/finance-domain.ts`'s `fromTransactionRow` derives provenance from this
  prefix, not the newer `source` column, because the prefix is already relied
  on by the sync overlap guard.
- `transaction-review.ts` — persistent transaction review models and validation.
  State is stored in `public.transaction_review_states` and mutated atomically via
  `public.set_transaction_review_state_atomic` using compare-and-set version tokens.
  Source triggers initialize all transactions to `needs_review` and automatically reopen
  entries with incremented versions whenever material bank facts change. Direct and
  projected ledger paths read `public.transaction_review_ledger` with `security_invoker = true`.
  The Transactions layout owns the persistent review context; each server page publishes a query/row/version signature before controls can act.
  Review versions are decimal text across the SQL view, API, client and archives.
  Independent owner-wide queue and integrity queries distinguish zero remaining work from missing state.
- The transaction page's private `app/transactions/_lib/ledger-page-data.ts` module owns its existing cookie-bound page, facet and detail queries.
  `components/transactions/LedgerTableRow.tsx` renders the desktop rows and date-group headers.
  Query ownership filters and review semantics remain in the loader; the page composes the controls and ledger.
- `ledger-columns.ts` — which optional ledger columns are visible, persisted
  as a repeated `col` GET param plus a `colsSubmitted` marker (distinguishing
  "every column explicitly unchecked" from "the menu was never touched," an
  ambiguity a plain multi-checkbox form can't otherwise resolve) rather than
  client state.
- `plaid-category-mapping.ts` applies user-authored Plaid detailed-category
  mappings before merchant rules, so a mapping is still explainable in the
  ledger and never mutates provider rows.
  The settings route replaces the set through the owner-checked
  `replace_plaid_category_mappings` RPC in one transaction.
- `bayes-categorizer.ts` is a bounded, local naive-Bayes suggestion engine.
  It only trains from the user's labelled rows and never sends transaction
  data over the network.
- `merchant-directory.ts` aggregates merchant totals from the ledger sign
  convention while excluding transfer groups, and `transaction-calendar.ts`
  builds the viewer-month heatmap data used by the transactions calendar.
- `tags.ts` — `planTagRename` treats renaming a tag to an existing name as a
  merge (a tag's identity is its name, not a row id); the actual rewrite runs
  through the `rename_user_tag` SQL function so it can never race a
  concurrent annotation edit into a lost update.
- `profile.ts` — `validateProfilePatch`: every field is optional, `null`
  clears it, an absent key leaves the stored value untouched (same PATCH
  semantics as the advice profile).
- `components/settings/settings-nav.ts` — `SettingsSection` +
  `sectionFromParam` (invalid/absent falls back to `"profile"`, never a 404 —
  Settings is a control center people bookmark) and the `DisplayPrefs`
  parse/validate pair: `parseDisplayPrefs` is forgiving (for reading whatever
  is already stored), `validateDisplayPrefsPatch` is strict (a write with a
  bad value fails loudly instead of silently substituting a default).
- `import.ts` — pure CSV-statement parsing/normalization for
  `/api/import/csv` (pre-Plaid backfill). Invariants: output uses the Plaid
  sign convention; imported rows carry deterministic `import-<hash>`
  transaction ids (the prefix marks non-Plaid rows — the overlap guard and
  any future logic key off it); rows on/after the account's earliest
  Plaid-synced date are skipped, never merged.
- `recurring.ts` — recurring streams (subscriptions + income).
- `dashboard.ts` — pure aggregation over RLS-scoped queries; exports
  `EXCLUDED_PFC` (transfers/loan payments are cash movement, not spending —
  every spend total in the app must apply it or credit-card payments get
  double-counted).
- `reporting.ts` — weekly PDF (pdfkit) + email (nodemailer). Runs under the
  cron with the **service client**, so every query must scope `user_id`
  explicitly. In production, missing `SMTP_*` env throws (never falls back to
  the public Ethereal test inbox); in dev, Ethereal + preview URL.
- `http.ts` — `requireUser()` / `requireAdmin()` return either an
  `AuthedContext` or a ready `NextResponse` (check `instanceof NextResponse`).
  `errorResponse()` hides details in production.
- `rate-limit.ts` — Postgres fixed-window limiter (`rate_limit_hit` RPC),
  **fails open** by design.
- `audit.ts` — best-effort `audit_logs` writes (never throws, never PII).
- `log.ts` — `logError` logs message/stack only; `redact()` for objects.
- `csv.ts` — RFC-4180 builder with spreadsheet formula-injection
  neutralization (leading `=+-@`/tab/CR on strings get an apostrophe prefix).

## The two Supabase clients

- `lib/supabase/server.ts` `createClient()` — cookie-bound, runs **as the
  user**, RLS applies. Default for reads in pages and routes.
- `lib/supabase/service.ts` `createServiceClient()` — secret key, **bypasses
  RLS**. Only for writes RLS intentionally blocks (tokens, synced data, audit
  logs) and cron jobs. Every service-client query **must** filter by
  `user_id` explicitly; RLS will not save you. (A missing filter here is
  exactly how the weekly report once leaked cross-user account balances.)

`lib/env.server.ts` (secrets, lazy getters) is guarded by `server-only`;
`lib/env.ts` holds the `NEXT_PUBLIC_*` values. Never import server env into
client components.

## In-app AI

Three routes, one client. `lib/ai-provider.ts` is `server-only` and is the
**only** place an Anthropic client may be constructed.

| Route | Purpose | Daily cap |
| --- | --- | --- |
| `/api/ai/insights` | Short "what changed" / "subscriptions to review" notes, persisted to `ai_insights` | 4 |
| `/api/ai/ask` | One grounded question about the user's own spending, no history, no memory | 10 |
| `/api/ai/receipt` | Receipt photo to merchant/amount/date extraction, matched against the ledger | 10 |

Invariants:

- **The payload is aggregates, not rows.** `buildInsightPayload()` reduces the
  privacy-safe export rows to month/category totals plus top merchants, capped
  at 6 months and 25 merchants. Balances, account names, masks, emails, and
  transaction-level rows never enter it. Widening what is sent is a privacy
  change and needs the same scrutiny as changing the CSV export.
- **The data contract is shared with the export.** Both go through
  `fetchPrivacySafeRows()` in `lib/export.ts`, so the `ai_export_enabled`
  gate covers both. Do not add a second path that reads transactions directly.
- **Consent is checked per request, server-side**, on top of that flag:
  `ai_settings.enabled` for the calling user. A client-side toggle is not a
  gate.
- **Degrade, never break.** With no `ANTHROPIC_API_KEY`, `ask` and `receipt`
  return 503 and `insights` serves `generateAiInsightSummaries()` from
  `lib/ai-insights.ts`, a pure local computation over the same rows. A
  provider exception takes the same fallback and is logged via
  `logError("ai.insights.provider", ...)`, never surfaced as a 500.
- **Receipt scanning is the one upload path.** The image leaves the app for
  the vision model and is never stored; the extraction returns to the client,
  which decides whether to attach it as a note through the existing annotate
  route. Keep it explicit and user-initiated.

## Subsystem invariants in full

- **MFA is enforced server-side.** `lib/mfa.ts` (`needsMfaStepUp`) is checked
  in both `proxy.ts` (pages: aal1-pending sessions are redirected to `/login`,
  which resumes at the TOTP prompt) and `requireUser()` (APIs: 401). Auth
  entry points: email+password and Google OAuth (`signInWithOAuth` →
  `/auth/callback`); both are subject to the same AAL check.
- Plaid `access_token`s are encrypted app-side before insert and never logged,
  returned to the browser, or stored plaintext.
- Cron routes (`/api/cron/*`) authenticate `Authorization: Bearer $CRON_SECRET`
  via `safeEqual`. Vercel sends this automatically for registered crons
  (`vercel.json`: daily sync 07:00 UTC).
  The weekly report is not a Vercel cron: `.github/workflows/weekly-report.yml`
  calls it hourly so each user can be served at their own local Monday 08:00,
  and the period stays due for the rest of the week so a dropped hour or a
  transient send failure can catch up. A send the provider rejects with a 5xx
  is permanent (`isPermanentDeliveryError`) and is not retried, otherwise an
  undeliverable address burns an attempt every hour until the period rolls.
- The monthly backup cron checks production `SMTP_FROM`, `SMTP_HOST`, `SMTP_USER`, and `SMTP_PASS` before collecting data or claiming deliveries. Missing settings return `503 SMTP_NOT_CONFIGURED` without changing the journal.
  The monthly backup cron deduplicates through `public.backup_deliveries`, a cron-only journal keyed on `(user_id, period)`.
  The insert claims a delivery; `send_started_at` is persisted before SMTP is contacted, and the completion write checks both errors and affected rows.
  Stale claims may be reclaimed after 30 minutes only if sending never started.
  Once sending may have started, a missing completion marker produces `BackupDeliveryUncertainError` and a failed cron response until an operator reconciles it with the mail provider.
  Mark confirmed delivery complete, or clear the send boundary only after confirming non-delivery; SMTP cannot provide atomic exactly-once delivery with Postgres.
  Failures before sending release their claim for retry.
- `/api/plaid/webhook` verifies the `plaid-verification` JWT outside sandbox:
  pinned `alg: ES256`, key via `webhookVerificationKeyGet`, signature checked
  with `dsaEncoding: "ieee-p1363"` (JWS raw r||s, not DER — omitting this
  rejects all genuine webhooks), body SHA-256 compared with `safeEqual`, 5-min
  `iat` freshness. Only sandbox skips verification.
- The CSV export contains only date/merchant/amount/category and is gated by
  the profile's `ai_export_enabled` flag.
- CSP (in `proxy.ts`, not middleware — Next 16 renamed it) is nonce-based with
  `strict-dynamic`; only Plaid + the Supabase host are allowed. New external
  scripts/hosts require a CSP change there. Vercel Web Analytics (`<Analytics/>`
  in `app/layout.tsx`) needs no CSP entry: its script is dynamically injected
  (trusted via `strict-dynamic`) and its beacons hit the same-origin
  `/_vercel/insights/*` (covered by `connect-src 'self'`).
- Every user table has RLS. Clients may write only user-authored data, never
  what a bank sync produced; `CLAUDE.md` lists the tables new code may write to.
  Some older tables also accept owner writes, including `holdings` and
  `securities` (manual holdings), `goal_accounts`, `linked_transfers`,
  `scheduled_transactions`, and `budget_templates`. `pg_policies` on an applied
  schema is the full answer.
- Migrations in `supabase/migrations/` are applied to production by hand. CI
  applies all of them to an empty database and runs the `scripts/check-*.sql`
  assertions, but never touches production. Code that reads a new column fails
  until its migration is applied.
- **Every new table needs explicit grants** for `authenticated` and
  `service_role`. New Supabase projects no longer grant them automatically, so
  a table without them fails with "permission denied" on a fresh install while
  working on an older project. RLS still decides which rows are visible.
- The reference-adoption transaction tools migration
  (`20261002100000_rules_transactions_adoption.sql`) adds the
  `plaid_category_mappings` and `merchant_aliases` tables, the Bayes provenance
  column, and the owner-scoped merchant merge function.
- Three private Supabase Storage buckets, all with user-prefixed-path RLS
  (`(storage.foldername(name))[1] = auth.uid()::text`): `receipts` (the receipt
  inbox), `avatars` (profile photo), and `statements` (the statement vault).
  Files are read through short-lived
  signed URLs; the existing `img-src 'self' data: https:` CSP directive
  already permits them, so a new bucket needs no CSP change.
- `public/sw.js` caches **only** content-addressed static assets (style/script/
  font/image) and only when `response.ok`. It never caches an HTML document and
  never precaches: documents render per-user financial data that Cache Storage
  would keep readable after sign-out, and a precached document outlives the
  build it came from, then points at `/_next` chunks a later deploy deleted
  (404 → the app renders completely unstyled). Navigations are network-only.
  `CACHE_NAME` is a constant, so the activate-time cleanup never fires, which is
  safe only as long as nothing but hashed URLs goes in.
- The proxy matcher excludes `sw.js` and `manifest.webmanifest`. Both are public
  files with no user data; routing them through the page-auth guard redirects
  them to `/login`, which breaks SW registration and makes the browser parse a
  login page as JSON. Matcher values must stay plain string literals: Next
  statically analyzes them at build time and silently ignores anything else, so
  `String.raw` (which Sonar's S7780 suggests) would disable the matcher.
- Bank-connection health: `ITEM` webhooks and sync failures set
  `plaid_items.status`/`error_code`; Settings offers update-mode reconnection
  (`/api/plaid/link-token` with `item_id` → `/api/plaid/reconnect`). Don't
  create a second item for the same bank to "fix" a broken one.
- Live updates: `components/AutoRefresh.tsx` re-renders the page every 2 min
  (no Plaid calls) and triggers `/api/plaid/sync` with `{source:"auto"}` at
  most once per 30 min — the window is enforced **server-side** via the
  `autosync:` rate-limit key (client timers/localStorage are only a courtesy).
  A consumed window returns 200 `{skipped:true}`, never an error; auto runs
  are recorded in `sync_jobs` but deliberately not in `audit_logs` (audit is
  for user actions). Don't shorten the window without checking Plaid quotas.
- Plaid-call frugality invariants: auto-pulls skip `refreshRecurringForUser`
  (manual Refresh + daily cron keep streams fresh); webhook verification keys
  are cached by `kid` (expired keys never cached); link tokens request
  `days_requested: 730` (max history, set per-link); `getDashboardData`
  fetches transactions **bounded to the 6-month render window** (oldest-date
  probe drives the month browser) — don't reintroduce a select-all, the
  2-minute auto re-render multiplies whatever this costs.

## Conflicting writes

Several saves check that the record has not changed since it was read. When it has, the database function raises `PT409` and the route answers 409 with a "changed, reload" message.
Never raise `40001` or `serialization_failure` for this. PostgREST treats those as "retry", repeats the call without limit, never answers, and holds a database connection even after the browser leaves.
`isConflictError` in `lib/db-conflict.ts` recognises both codes, so the app works before and after `20261230161101_conflict_errors_without_retry.sql`.
`tests/unit/db-conflict.test.ts` fails if a later migration raises `40001`.

## Shared recurring inputs

`lib/recurring-data.ts` loads paged stream, manual-item, and persisted payment-link inputs for both Dashboard and Recurring.
`lib/recurring-page.ts` expands occurrences by calendar month and consumes each linked payment once, while the loader validates payment owner, account, and sign.
`lib/dashboard-recurring.ts` adapts these occurrences to Dashboard reminders and one-off forecast events, excluding completed payments from future cash requirements.
An account or institution filter excludes unassigned manual recurring items.
The current-month Dashboard includes next-week occurrences that cross into the next month.

## Verified statement reconciliation and atomic manual entries

`GET /api/accounts/reconcile` uses the caller-bound `get_reconciliation_preview` RPC, with ownership, MFA, and revocation checks inside the database.
The preview starts from an explicit end-of-day opening balance for a first statement, or the last statement with a verified `basis` for subsequent statements.
Cleared transaction deltas determine the difference; the live account balance is not part of the statement calculation.
Outstanding transactions carry forward from the original opening date.
The service-only `save_reconciliation_atomic` RPC validates a revision, locks account and transaction inputs, and commits annotations, an optional explicit adjustment, and the statement record as one transaction.
A user-scoped request UUID and canonical request payload provide retry safety.
Legacy statements remain historical records and do not become verified anchors automatically.
During schema-first rollout, authenticated clients retain only the old insert columns behind owner, MFA, and revocation checks; they cannot insert a verified basis or retry result, nor update/delete statement history.

The service-only `create_manual_transaction_atomic` RPC persists a new manual transaction together with its requested note, owner-validated goal link, and any spending-related goal progress.
Neither route invokes another HTTP handler to perform dependent writes.
Both RPCs explicitly verify ownership despite using a service client.

Subscribed calendars load the same persisted recurring inputs and expand the same occurrences as the Recurring page, with owner-scoped scheduled entries included as single events.
Daily maintenance discovers every profile, including manual-only users, and promotes each user's due entries before snapshots and recurring processing.
Promotion failures are reported in the existing partial-failure response and alert path.

## Saved import layouts (reference adoption 1.1)

`importProfiles`, default off, gates Settings controls and the profile fields on import preview/commit.
`lib/import-profiles.ts` matches ordered, normalized CSV headers and validates column maps, sign conventions, explicit date order, and skipped logical records.
`lib/import-profile-preview.ts` reads owner profiles through the cookie client and returns choices when more than one layout matches.
Preview snapshots the validated layout on `import_review_batches.layout_profile` without saving a reusable profile.

With `importHistory` enabled, preview also snapshots the applied layout name and each staged row's review flags.
After ledger and annotation writes succeed, the service-only `finish_import_with_history` RPC locks the owner batch, marks its newly committed review rows, and records counts, account ids and names, actor, and last commit time atomically.
Replays leave history unchanged; later partial commits accumulate the batch's imported rows and refresh the remaining skipped count.
Imported counts describe file rows processed, including updates to existing ledger transactions, rather than claiming every row was newly inserted.
Existing batches retain unknown metadata; no backfill infers timestamps, flags, or target accounts.
The cookie-bound `/settings/import-history` page reads only the current owner's committed batches, 25 per page, and is linked from Settings > Data only when the flag is enabled.
Import batch and review-row writes are service-only; authenticated clients retain their MFA/revocation-gated owner reads.
The legacy one-shot `/api/import/csv` path does not create review batches and is outside this committed-batch history.

After a durable import, the service-only `save_committed_import_profile` RPC requires a committed owner batch with committed rows, serializes the 100-profile owner quota, and refuses duplicate names.
`import_profiles` permits only authenticated owner reads with MFA and session-revocation gates; no authenticated writes or RPC execution are granted.
The profile feature does not change specialized application-export parsers or outbound financial data.

## Bank CSV preflight (reference adoption 1.2)

`importPreflight`, default off and dependent on `importProfiles`, adds a read-only check before the Settings import preview stages rows.
`lib/import-preflight.ts` reports physical file lines for malformed dates, ambiguous date order, unsafe number formats, oversized amounts, mismatched row widths, competing debit/credit fields, and duplicate normalized transactions.
It detects delimiters and possible leading headers without rewriting the source file or silently changing conventions.
Duplicate rows remain warnings because identical purchases can be legitimate; other errors require correction before this UI proceeds.
`POST /api/import/preflight` uses cookie authentication, a fail-closed per-user rate limit, bounded multipart/file sizes, and count-only audit metadata.
Responses cap detailed issues at 100 while retaining the full issue count, and files over 20,000 data records are refused rather than truncated.
Dedicated OFX and application-export validation remains with the existing specialized preview parsers.

## Import wizard interactions (reference adoption 1.3)

`importWizard`, default off, enhances the existing Settings Data import surface without adding a second parser or commit path.
`components/settings/ImportWizard.tsx` scopes file-drop listeners to the mounted import screen, ignores non-file or already-handled drags, prevents navigation during busy imports, and removes listeners on unmount or disablement.
The existing native file input remains keyboard-accessible, using the shared Input primitive's standard React 19 ref prop.
`ImportReviewSection.tsx` reuses existing column mapping and parsed-row review, displays four steps, and focuses mapping, review, and completion when those stages become available.
Choosing or clearing a file resets the previous batch, selection, layout settings and diagnostic state before another commit is possible.
Changing date, sign, layout, or leading-row settings invalidates the current preview and requires another review; controls are disabled during wizard requests.
