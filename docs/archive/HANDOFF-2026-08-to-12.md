> Session notes from docs/HANDOFF.md, 2026-08 to 2026-12.
> Historical: "unmerged", "unapplied" and "deferred" describe the day each entry was written.
> Current state is in [TODO](../TODO.md) and [HANDOFF](../HANDOFF.md).

## 2026-12-30 — Correctness and Sure comparison

[The review](../reviews/2026-12-30-correctness-and-sure-features.md) lists the defects and additions.
Any read that can pass 1,000 rows must use `fetchAllRows` from `lib/paged-query.ts`, ordered by something unique.
Investment history carries each account's last value forward; use `portfolioExternalFlows` with it, not the raw flows.
Allocation targets are stored in `profiles.dashboard_prefs.allocationTargets` and need no migration. The four new insights do.

## 2026-12-29 — Workflow comparison

The Accounts chart aligns currency snapshots by calendar date. Range selection is relative to the newest snapshot. The notification preview reads up to 20 items per tab on demand, leaving read state and settings to the full page. Recurring filters affect occurrences only.

## 2026-11-30 — UI audit fixes, quick wins, and release-candidate flags

Branch `ui/audit-fixes-and-quick-wins` (based on `main` `c507850f`) resolves
the UI, layout, accessibility, and shell audit findings across the app:
- Fixed the desktop modal drawer shift (`globals.css`), the 375px `RecurringCalendar`
  `sr-only` overflow root cause, `AccountPreferences` visual reorder/refresh,
  filtered-to-empty Accounts state, Transactions checkbox column alignment,
  `DayHeaderRow` `colSpan`, `TableToolbar` empty bulk-edit box, `TransactionSortMenu`
  mobile positioning, `Modal` focus-trap backdrop `tabIndex`, `Disclosure` 44px touch
  targets, `UndoToast` timer race, `AppSidebar` skeleton Supabase queries,
  `RecentActivity` clickable rows, `RecurringWidget` duplicate empty CTA, and
  Forecasting `earmarkedCapital` privacy-blur hooks.
- Added Notifications "Mark all read", API token copy/loading/scopes, Saved Reports
  two-step delete confirmation, expanded `⌘K` Command Palette with all Settings
  sections, inline Forgot Password on `/login`, in-app "Ask your money" modal wired
  to `/api/ai/ask`, Monarch quiet motion + `BudgetWidget` current-month pace tick,
  and route-level `error.tsx` boundaries across all 12 remaining primary routes.
- Enabled 10 ready release-candidate flags (`transactionTimes`,
  `ledgerKeyboardNavigation`, `ownerAttributionDots`, `onboardingTour`,
  `releaseHighlights`, `cashFlowWaterfall`, `goalVisuals`, `budgetDailyAllowance`,
  `budgetOverAllocation`, `planningCalculators`).
- `npx npm-check-updates` reported only `nodemailer` patch (`10.6.1 -> 10.6.2`) and
  the 4 deferred majors (`@types/node` 26, `eslint` 10, `plaid` 52, `typescript` 7).
- Verification: `tsc --noEmit`, `npm run lint`, `node scripts/validate_palette.js`,
  `npm run build` (Next.js 16.4.6 Turbopack), and full unit suite passed.

## 2026-11-17 — continued browser acceptance testing

See the latest section of `MONARCH_PARITY.md`: synthetic drawer failure/retry and
focus tests passed manually; authenticated search, sort, month and calendar URL
reload checks passed. Primary routes rendered read-only. Removed temporary fixture;
returned local tab to Dashboard and reset viewport. No real data/settings changes.
Playwright remains blocked by a missing browser executable. Typecheck/lint pass
(existing plugin warning); the final isolated full unit run passed 580 files / 6,476 tests (after two
interrupted attempts). Palette and graph update also completed.
Mobile calendar root/body width discrepancy remains unverified. Continue same PR
scope; no commit/PR yet, and the broader parity checklist remains incomplete.

## 2026-11-17 — local authentication unblocked; recurring query fix verified

User started localhost:3001 and completed Google authentication. Fixed the runtime
`recurring_query_failed:transactions` by using the shared 150-ID PostgREST URL
budget instead of 500-ID batches for recurring stream/transaction lookups. The
request-length regression fails before and passes after; 36 focused tests,
typecheck and targeted lint pass. Signed-in local Dashboard, Transactions drawer,
and Accounts now render. See `docs/MONARCH_PARITY.md` for verification details.
Earlier server/login blockers are resolved. Continue remaining parity work on the
same branch; no PR/commit yet. Preserve the unrelated `.opencode` edits.

## 2026-11-17 — parity continuation, local runtime still blocked

Continued the same uncommitted `ui/monarch-workflow-parity` work: annotation
unsaved-draft confirmation, pending-save close protection, synthetic retry/reopen
coverage, recurring upcoming/overdue selection with source-identity deduplication,
budget exploration disclosure/320px rail, and compact goal scenarios/debt link.
Six focused unit files (74 tests) and typecheck passed. The final recurring recheck passed 11 tests, including the collision
regression; targeted lint, graph update, and diff whitespace checks passed. See `docs/MONARCH_PARITY.md` for canonical gaps.
A loopback-only server retry failed with `listen EPERM 127.0.0.1:3001`; the port
is not reachable. The browser connection exists, but working-tree rendering and
browser tests still need a running development server/test browser. No PR yet.
Preserve both original `.opencode` edits. Do not merge or deploy.

# FundFlow Session Handoff

This is a dated verification and implementation log.
PRs #225 and #226 merged on October 13, 2026; their pre-merge branch descriptions below are historical.
Use [the deferred-work tracker](TODO-checkpoints-2026.md) for current source status and remaining acceptance gates.
A recorded deployment or local test result does not verify a later production build.

## 2026-11-17: Monarch workflow parity, in progress

Branch `ui/monarch-workflow-parity`, base and verified remote main
`1417272cbc7feaea1efb732ded58330e8106380e`. PR #242 is merged; the old first-pass
"unmerged" entry below is historical. The user requests **all gaps in the same PR**,
and to open that PR once finished. Do not merge or deploy.

[The active checklist](../MONARCH_PARITY.md) owns live observations, implemented
changes, remaining gaps, verification limits and resume prerequisites. Browser
access works. Both signed-in apps were inspected read-only across primary pages;
real financial data/settings were not edited. Tabs returned to dashboard and the
FundFlow viewport override was reset.

Working-tree changes: compact URL-driven dashboard filters; disclosures preserving
secondary workflows; equal widget columns; working local net-worth/recent-entry
selectors; honest navigation labels; quieter budget/account/recurring/ledger rows;
unsigned neutral outflows; page-scoped transaction summary; accessible right-side
annotation drawer. Financial APIs, flags and calculations are unchanged.

The full unit suite passed 580 files / 6,474 tests. Typecheck and palette passed;
lint had no errors (existing unrelated plugin warning). Final focused recheck passed 4 files / 45 tests, including the calendar-window
regression. Typecheck, lint (same existing warning), and diff checks passed again.
Development server, build font download and browser-test launch are blocked as
listed in the checklist. New browser tests are authored but **not verified**.
No authenticated mutation/save/reload acceptance has been performed.

Preserve `.opencode/opencode.json` and `.opencode/plugins/graphify.js` unchanged;
they were dirty before this task. Never stage graph outputs. No new PR, commit,
push, merge, deployment, database migration or dependency change at this checkpoint.
Continue this work rather than starting a second parity branch/PR.

## 2026-11-16: Monarch look and feel, first pass (unmerged)

Branch `ui/monarch-look-and-feel` adds [a measured visual reference](../MONARCH_LOOK.md) and restyles the shared chrome to it: tokens and type roles, the sidebar, the page top bar, edge-to-edge content, and the card, button, tab, segmented, dropdown, and input primitives.
Page-level work is listed under "Not yet matched" in that document.
Typecheck, lint, palette validation, and the unit suite (579 files, 6,471 tests) passed locally.
The signed-in app was **not** viewed after the change: the local build needs a sign-in that was not available, so only the login page was seen rendered.
No production build, Playwright run, or visual-baseline update was done, and nothing is committed or pushed.
`npx npm-check-updates` found one minor update (`@anthropic-ai/sdk` 1.9) and three majors (`@types/node` 26, `eslint` 10, `typescript` 7); none were applied, to keep this change to styling.

## 2026-11-16: Review follow-up check and migration

Each finding in [the review](../reviews/2026-11-15-repository-review.md#implementation-status-2026-11-16-pr-239) was checked against PR #239; three small defects were fixed (claim contention recorded as a failed job, deadline-cut users stamped as maintained, import order in `lib/audit.ts`) and a render race in the manual-assets browser spec was removed.
Typecheck, lint, and the unit suite (6,471 tests) passed locally, and all hosted checks passed on `0ecc6ce`.
`20261115130000_cron_delivery_windows.sql` was applied to the production Supabase project in one transaction and verified by query: the journal table has RLS on with no client grants, the three functions are executable by the service role only, and both new columns exist.
The remote migration history now ends at `20261115130000` and does not contain `20261025090000`.
No live bank, email, or AI-provider flow was exercised.

## 2026-11-15: Repository review follow-up

The remediation adds recoverable Plaid sync failures, update-mode prompts for reconnect and new accounts, provider cleanup ahead of storage deletion, durable digest and cron-alert delivery windows, fair maintenance ordering, checked audit writes, and AI timeout, quota and retention controls. It also pins CI and updates local tooling, moves the read-only aggregates endpoint to `/api/v1/aggregates`, fixes the rent-versus-buy and zero-balance debt calculations, and reviews the dark flag backlog.

The migration and owner acceptance gates are listed in [the tracker](TODO-checkpoints-2026.md#current-review-repository-review-2026-11-15). The migration was exercised against an embedded PostgreSQL instance with a minimal schema and service-role privileges. Live Supabase, bank authentication, email delivery, and the separate major dependency upgrades require their own verification.

## 2026-11-15: Repository review

Documentation only: adds [the 2026-11-15 review](../reviews/2026-11-15-repository-review.md) and a pointer in [the tracker](TODO-checkpoints-2026.md#current-review-repository-review-2026-11-15).
No source, migration, flag, dependency, or production state changed.
Local gates on `main` at `37908d5`: typecheck, lint, palette validation, and the unit suite (579 files, 6,462 tests) passed; `npm audit --audit-level=high` passed with eight dev-only moderate advisories below the threshold.
The production build, Playwright, and the integration suite were not run.
`npx npm-check-updates` found six patch, six minor, and four major updates (`eslint` 10, `typescript` 7, `plaid` 51, `web-push` 4); none were applied so the gate results describe `main` unchanged.
`graphify` is not installed in this environment, so the graph was neither queried nor updated.

## 2026-10-25: Bill search

Adds `/transactions/search` and `lib/bill-search.ts`: a name or exact-amount lookup that returns date, time, provider, total, and the paying card, with every query filtered on `user_id`.
Plaid's optional time of day is stored by the new `20261025090000_transaction_datetime.sql` behind the `transactionTimes` flag; rollout order is in [the tracker](TODO-checkpoints-2026.md#bill-search-and-transaction-times-2026-10-25).
Local validation: typecheck, lint, production build with placeholder public configuration, and the full unit suite passed.
Minor and patch dependency bumps were applied; that checkpoint deferred ESLint 10 and TypeScript 7 for compatibility. Current major-version decisions are tracked in Dependabot configuration.

## 2026-10-13: Planning PR quality follow-up

PR #226 replaces non-null assertions with narrowed/checked values and splits decimal validation into whole/fraction checks. The Sonar follow-up adds explicit alphabetical currency comparison, stable schedule/ladder keys, unambiguous input labels, and clearer test/error conventions. Focused validation passes 74 unit tests, six mobile/desktop browser tests, lint, and typecheck. The preceding full-suite results below remain the baseline; hosted checks validate the updated commit.

## 2026-10-13: Budget, goal, and debt planning

Branch `feat/budget-goal-debt-planning` is stacked on PR #225, whose isolated quality follow-up is `f644998`. The [15-feature contract](../superpowers/archive/specs/2026-10-13-budget-goal-debt-planning.md) covers budget search/attention/sorting/pace/transfer preview, savings cadence/lump sum/pauses/milestones/deadline funding, and debt lump sums/assumptions/target payments/monthly schedule/payment ladder. See [architecture](../ARCHITECTURE.md#budget-savings-and-debt-scenarios) for calculation and currency boundaries.

Independent review reproduced and fixed the shared debt engine's incorrect first-month-interest rejection: valid payoff plans may initially capitalize interest, and tiny balances may round monthly interest to zero. Regression tests cover both. A legacy null-APR fixture now declares its known USD currency; unknown provider currencies remain excluded. The earlier PR's separate follow-up reduces filter complexity, retains bounded sequential reads, and makes overflow regions keyboard accessible without permanent tab stops.

Final local validation: 6,437 coverage tests passed, with 99.32% lines and 95.04% branches; 6,432 future-clock unit tests passed; all 74 browser tests passed. Typecheck, lint, production build with placeholder public configuration, palette validation, focused complexity checks, and dependency audit (zero vulnerabilities) passed. Browser tests exercise real components at 375px/1440px, editing/reset/error states, privacy blur, accessibility, scrolling, and no scenario storage/network writes. Hosted status belongs to the PR; these checks do not establish live authenticated database acceptance.

Twenty-two integration files and three integration tests remain skipped without disposable service configuration. No new dependencies were needed; freshness checks found no further patch updates, while major toolchain/provider and unrelated platform upgrades remain deferred for compatibility work. The normal browser download was unusable, so tests used a temporary Chromium binary without changing repository dependencies. `graphify update .` remains unavailable because the binary is missing.

No AI behavior, database migration, feature flag, production data, merge, or production deployment changed. Scenarios remain memory-only, goal amounts retain existing USD semantics, and debt plans never combine currencies.

## 2026-10-13: Transaction and reporting essentials

Branch `feat/transaction-reporting-essentials`, based on main `70adee4`, adds the 15 features in [the acceptance contract](../superpowers/archive/specs/2026-10-13-transaction-reporting-essentials.md).
The ledger adds custom dates, tags/untagged, note search, cleared state, source, receipts, and split filters before sorting, counts, pagination, and calendar grouping.
Reports add presets, adjacent periods, named selectors, prior-period/prior-year comparisons, category variance, daily/weekly/monthly trends, spending habits, and print/save-to-PDF.

Metadata reads stay owner-scoped, bounded to the shared request-size budget, and fail closed on incomplete results.
Comparison data uses the same scope and filters, remains currency-separated, and is suppressed when either period is incomplete or lacks that currency.
Saved reports validate/migrate on read; manual-account labels stay separate from currency/rule projection and remain readable for empty-period selections.
Printing retains privacy blur, report context, visible warnings, and explicit transaction-page bounds.
The mobile transaction-table scroll region is keyboard accessible.

Local validation passes 6,389 coverage tests (99.32% lines, 94.99% branches), 6,384 future-clock unit tests, 66 browser tests, lint, typecheck, palette validation, the placeholder-config production build, and a zero-vulnerability dependency audit. Hosted checks are tracked on the PR. Synthetic component browser checks cover mobile/desktop controls, navigation, forms, accessibility, and private printing; live authenticated database/storage acceptance and the OS print dialog remain outside those checks.
Twenty-two integration test files require disposable service configuration and remain skipped.
The ordinary Chromium download was corrupt in this environment; the existing browser suite ran using a temporary Chromium binary with no added repository dependency.
`graphify update .` could not run because the binary is unavailable; no generated graph output is committed.

The required dependency freshness check led to patch updates for the database client, test runner/coverage package, and dotenv.
Major TypeScript, ESLint, and bank-provider SDK upgrades are deferred for dedicated compatibility work; unrelated platform/minor upgrades remain out of scope.
No AI behavior, database migration, feature flag, production data, deployment, or merge changed.

## 2026-10-03: Production acceptance after PRs 220 and 221

PRs #221 and #220 were merged after their 14 hosted checks passed, using the owner's explicit approval to bypass the remaining branch-policy gate.
Production alias `fund-flow-swart.vercel.app` resolves to READY deployment `dpl_G9EkbmNL3ahaiDFBLrU2tQgesdoz` at main `27d951a0371687436013b68871ccdf7bc414941b`.
Its tracked tree matches the tested #220 head.
The report-shortcuts change was reverted by #221 and is not part of this production release.

Signed-in Chrome checks on October 3 at approximately 20:25-20:40 PDT covered all primary navigation pages, dashboard Monitor, monthly review, reports Trends, receipts, recurring calendar/history, transaction filters, and opening/canceling editors.
The exact-amount boundary returned matching pending and posted rows, invalid amount ranges were rejected, native keyboard month entry changed the query, and canceled cleared-state edits reset on reopening.
Date/filter popovers fit 375px; data settings had no horizontal overflow at 375px or 768px.
See [the detailed review](../reviews/2026-10-03-functionality-and-sure-review.md#post-merge-production-verification) for evidence and limitations.
No financial data, consent, connection, credential, or setting was changed.

Visual inspection found the closed Sort trigger painted above open query popovers.
The focused `fix/transaction-popover-stacking` follow-up raises that trigger only while its own menu is open.
An integrated toolbar/query fixture reproduces the old behavior through browser hit testing at 375px and 1440px, then passes with the fix.
Local verification passed 56 synthetic browser tests, 6,233 coverage tests (99.31% lines, 94.96% branches), lint, typecheck, palette validation, placeholder-config production build, and dependency audit.
The strengthened hit-testing regression passed again after the full browser run.
Twenty-two integration files remain skipped without disposable service configuration.
Graph refresh completed with the existing optional SQL-parser limitation.
This follow-up is separate from deployed main and has not been merged or deployed.
The original checkout's unrelated changes and prior review worktrees remain untouched.

## 2026-10-03: Functionality review and initial Sure filter parity

Work is isolated in `/private/tmp/fundflow-main-review-20261003` on `fix/post-merge-functionality-review`, based on fetched/pulled main `dcedce4`.
The original checkout's unrelated edits remain untouched.
See [the review and feature-gap matrix](../reviews/2026-10-03-functionality-and-sure-review.md) for reproductions, acceptance boundaries, and remaining risks.

Implemented annotation field preservation, recurring history search repair, mobile/cancelled reconciliation-state fixes, closed-editor listener cleanup, calendar-flag fallback, complete date-filter clearing, accessible/recoverable manual holdings, and receipt-picker overflow/request recovery.
Started Sure parity with owner-scoped ledger amount bounds and posting status, including query navigation and saved-view serialization.
The Sure live tab was denied by the browser approval control; comparison uses its pinned public source, without copying AGPL implementation.
Live FundFlow testing was read-only, and all write/failure tests used synthetic data.
No production data, migration, flag, token, or setting changed.

Baseline main passed 6,210 unit tests and lint.
Local coverage passed 6,233 tests with 99.31% lines and 94.96% branches; 22 integration files and three tests were skipped without disposable service configuration.
The 2030 future-clock run passed 6,228 unit tests, and the final browser suite passed 54 tests.
Lint, typecheck, palette validation, zero-vulnerability dependency audit, and the placeholder-environment production build passed.
Hosted verification is tracked on the new PR separately; this work is not merged or deployed.
Remote migration inventory matches all 112 reviewed main versions.
The graph is refreshed; optional SQL graph extraction is unavailable without its parser dependency.
The remaining split-write atomicity risk needs a transactional database operation and disposable rollback/concurrency acceptance, not production failure injection.

## 2026-10-03: Post-merge review fixes and recurring cleanup

A signed-in walk of every live page after the #205 to #217 merge found no broken page, but several wrong numbers; branch `fix/net-worth-change-and-price-alerts` fixes them, each with a regression that fails without it.
- Accounts "1 month change" differenced the summed balance series, so an account whose history began mid-window counted its whole balance as a gain (+$39,463.64 shown against a real change near +$11.5k); it now sums each account's own change.
- Cash Flow, Reports (Sankey and breakdowns), and the cumulative-spend chart summed `abs(signedAmount)` for expense rows, so refunds added to spending; they now net like `financeTotals`, closing a $272.22 September gap against the dashboard.
- Subscription price-spike alerts skip inflow streams and UNKNOWN-cadence streams (card payments).
- The next paycheck falls back to wage deposits (`INCOME_WAGES`, three regular deposits, latest within two periods) and prefers wages over interest; Safe-to-Spend now holds back unpaid past-due recurring bills.
- Cross-account duplicate suggestions require matching account masks when both are known.
- Recurring Manage lists active streams only and folds dismissed or ended copies into one de-duplicated disclosure; every active stream can be dismissed.

Production data change, made through `PATCH /api/recurring` as the owner and reversible with Restore: WSDOT and Evergreen Pediatrics dismissed, YouTube Premium on the Platinum card restored.
Lily Massage is still awaiting the owner's review.
Unverified until deployed: the corrected figures in the browser.

## 2026-10-03: Stack #205 to #217 merged and deployed

PRs #205, #206, and #208 through #217 were reviewed one by one, fixed where needed, and merged to `main` in stack order; `main` is `a28fd822`.
Review fixes, each with a regression that fails without it:
- #208: `record_private_loan_payment` refused nothing after settlement and replayed only earlier payments, so a back-dated or post-settlement payment could repay more than was owed; it now refuses both, asserted in `scripts/check-review-remediation.sql`. The route awaits its helpers so RPC failures reach `errorResponse`, and impossible dates are rejected as 400.
- #213: account deletion removed avatar and receipt objects but left every PDF in the private `statements` bucket; it now walks the user's nested statement folders, removes each object before deleting the auth user, and fails closed.
- #214: the server-rendered goal detail page used the browser helper `localMonthKey()`; it now resolves the viewer's month with `resolveViewerToday`.
- #216: the security-definer `household_report_aggregates` RPC checked membership only; it now applies `private.session_not_revoked()` and `private.mfa_satisfied()`, asserted in `scripts/check-rls.sql`. Accepting a reports-only invite now requires an account without its own bank links, manual accounts, or households, because that role hides every financial row including the user's own and the app has no leave-household flow.

Before merging, each child branch merged its updated parent (and #215 merged #214) so every exact tested head equals what landed; `main` is tree-identical to the #217 head that passed.
Every PR head passed all hosted checks, and direct SonarCloud queries reported gate OK, zero unresolved issues, and zero hotspots to review on each exact head.
The eight migrations `20261003100000` through `20261006130000` were applied to production before the merges, and `supabase migration list --linked` shows every local migration present remotely.
Vercel's production deployment of `a28fd822` completed; `https://fund-flow-swart.vercel.app/login` returns 200 and the new feature routes return 404 because their flags are off.
No feature flag was changed; every new release flag remains off.
Signed-in Supabase Auth, RLS, Storage, and browser journeys remain deferred until an approved disposable `TEST_SUPABASE_URL` target exists.

## 2026-10-03: Exact-head hosted verification complete

PR #204 is merged at `eaf1b0c4a5ca552ceadabe54465939a98cd0d901`.
Draft PRs #205, #206, and #208 through #217 are green at their exact current heads across GitHub checks, Vercel, Codacy, and SonarCloud.
The latest MCP head is PR #217 at `4fac4255285f5e2e30d152ce749a8087762f528f`.
Direct SonarCloud issue searches report zero unresolved issues and `new_violations=0` for PRs #205, #206, and #208 through #217.
The final MCP scanner cleanup extracted the numeric union into `McpNumericValue`, removed the nested category ternary, and avoided object stringification in budget categories.
Local MCP tests, ESLint, TypeScript, diff checks, graph refresh, and hosted lint/build/test, E2E, analysis, Codacy, SonarCloud, and Vercel checks pass.
The checklist implementation is complete through 13.7.
Remaining work is release acceptance and owner-controlled delivery: keep all feature flags off, leave additive migrations unapplied, and defer signed-in Supabase Auth, RLS, Storage, and browser journeys until an approved disposable target is available.

## 2026-10-03: Checklist 12.3 read-only MCP endpoint

Worktree: `/private/tmp/fundflow-mcp-aggregates`, branch `feat/mcp-aggregates`, based on aggregate-only household commit `4ad14d0`.
The feature-gated `/api/mcp` route is documented in `docs/api/mcp.md` and supports GET or read-only POST requests for bounded aggregate projections or the separately scoped export-row contract.
`mcp:aggregates` returns only month/category totals and counts, category budgets, recurring category/frequency totals, and net-worth trend.
`mcp:export-rows` is separately required for date/merchant/amount/category rows and honors `ai_export_enabled`.
Both paths verify revocation, expiry, and named scopes through `verifyApiToken`, apply IP and user rate limits, and record an audit event.
The `mcpEndpoint` flag remains off; no migration, deployment, token, or production setting changed.
Focused MCP, token, export, TypeScript, ESLint, and diff checks pass.
The next step is exact-head hosted verification for the stacked PR and direct Sonar issue/hotspot confirmation.

## 2026-10-03: Checklist 12.2 aggregate-only household role

Worktree: `/private/tmp/fundflow-household-aggregate`, branch `feat/household-aggregate-role`, based on the scoped-token prerequisite commit `855e0632ead132e75f19de0562bdf079097c012b`.
The additive migration `20261006130000_household_reports_only.sql` adds `reports_only` membership and invite roles, a security-definer `household_report_aggregates` RPC with a written month/category/totals/counts allowlist, two-year range bound, and minimum group size of three, plus restrictive authenticated policies that block reports-only direct table rows.
The feature-gated `/api/household/aggregates` route validates the bounded filters and calls only the RPC.
Invite creation and acceptance propagate the selected role only when `householdReportsOnly` is enabled, preserving the released member path before the migration is applied.
The service-client PDF report path refuses reports-only members.
The `householdReportsOnly` flag remains off, and the migration, deployment, and rollout are not performed.
Focused route and migration tests pass, as do TypeScript, ESLint, and `git diff --check`.
The next step is the read-only MCP endpoint, followed by exact-head hosted checks for this PR.

## 2026-10-03: Checklist 13.7, goal visuals

The active continuation is `/private/tmp/fundflow-goal-visuals` on `feat/goal-visuals`, stacked on PR #213's exact green head `68115041b75f47950dd5b8584b4a9795c71a311f`.
Checklist 13.7 adds `/goals/[id]` behind the default-off `goalVisuals` flag, with a progress ring, accessible status badge, and a bounded funding projection derived only from observed funding and the existing monthly pace.
The chart has direct labels and an expandable table twin; no migration, deployment, merge, or production flag change was performed.
Focused goal projection, goals UI, and feature-flag tests pass; lint, typecheck, palette validation, graph refresh, and diff checks pass.
The remaining checklist workstreams are 12.2 and 12.3.

## 2026-10-03: Checklist 12.3 scoped-token prerequisite

The scoped-token prerequisite is implemented in `/private/tmp/fundflow-scoped-tokens` on `feat/scoped-api-tokens`, stacked on PR #213's exact verified head `68115041b75f47950dd5b8584b4a9795c71a311f`.
Migration `20261006120000_api_token_scopes.sql` adds and backfills `api_tokens.scopes` with the explicit legacy `export:rows` capability, then constrains stored values to the named export and MCP capabilities.
`verifyApiToken()` requires a scope and returns the validated user id plus scopes; JSON, CSV, and QIF token exports explicitly require `export:rows`, and token minting validates requested capabilities after step-up.
Focused token, export, schema, lint, typecheck, and diff checks pass.
The migration is unapplied, and no production token or flag state changed.
The next slice is 12.2 aggregate-only household access, followed by the final 12.3 MCP endpoint.

## 2026-10-03: Checklist 13.6, statement vault

Worktree: `/private/tmp/fundflow-statement-vault`, branch `feat/statement-vault`, based on PR #212's exact verified head `d559a96d3edd0b8678c42badc8f5c25b48dab5fb`.
Checklist 13.6 adds a feature-gated private PDF statement vault with account ownership checks, bounded PDF validation, metadata-only listing, deletion, audit actions, and a text-labelled 12-month covered/missing/duplicate grid.
The additive migration `20261003100000_statement_vault.sql` creates `account_statements` and a private `statements` bucket, with no browser storage policies; route handlers use the service client only after authenticated ownership checks.
The `statementVault` flag remains off, and the migration, deployment, and rollout are not performed.
The API contract is documented in `docs/api/statement-vault.md`.
Local verification passes 557 test files and 6,141 tests, coverage at 97.39% statements, 94.55% branches, 97.97% functions, and 98.80% lines, TypeScript, ESLint, the placeholder production build, palette validation, npm audit, graph refresh, and `git diff --check`.
The exact-head hosted checks and direct Sonar issue/hotspot confirmation remain next.
The remaining checklist workstreams are 12.2, 12.3, and 13.7.

## 2026-10-03: Checklist group 9, external-services disclosure

Worktree: `/private/tmp/fundflow-services-disclosure`, branch `feat/services-disclosure`, based on PR #211's exact verified head `48089a2cb8d69621240bd54688e21d7f61a47a2b`.
Checklist 13.5 adds a read-only Settings > Privacy registry for Supabase, Plaid, configured SMTP or Resend-compatible delivery, browser push, and opt-in Anthropic calls.
Each entry is source-linked and states its purpose, data sent or received, trigger, and optionality; the registry does not alter provider behavior or consent.
Focused settings, registry, TypeScript, and ESLint checks pass, with graph refresh and `git diff --check` also passing.
The next step is to push and verify the stacked draft PR at its exact head, including direct Sonar issue and hotspot counts.
No migration, production flag change, deployment, or merge occurred.
The remaining checklist workstreams are 12.2, 12.3, and 13.6 through 13.7.

## 2026-10-03: Checklist group 8, dashboard layout and cash-flow transparency

Worktree: `/private/tmp/fundflow-dashboard-waterfall`, branch `feat/dashboard-waterfall`, based on PR #210's final head `f5d825342c8a3b06a248769ed51a170f7b9e49c6`.
The slice implements checklist 13.3 with optional drag and keyboard reorder controls and persisted compact, standard, and expanded widget density presets.
Checklist 13.4 adds an opt-in cash-flow waterfall for income, expenses, and savings with direct labels and a table twin.
The `dashboardWidgetLayout` and `cashFlowWaterfall` flags remain off; no migration, production flag change, deployment, or merge occurred.
Local full tests pass with 554 files and 6,130 tests, plus TypeScript, ESLint, the placeholder production build, graph refresh, and `git diff --check`.
The next step is to push and verify the stacked draft PR at its exact head, including direct Sonar issue and hotspot counts.
The remaining checklist workstreams are 12.2, 12.3, and 13.5 through 13.7.

## 2026-10-03: Checklist group 7, onboarding and release transparency

Worktree: `/private/tmp/fundflow-planning-onboarding`, branch `feat/onboarding-transparency`, based on PR #209 head `04b2b767586ecf391e5ea96ef405a7882a6caa10`.
Draft PR #210 is open at `f5d8253`; its final exact-head hosted checks and direct Sonar verification pass with zero unresolved issues and zero hotspots awaiting review.
Checklist 13.1 adds a first-run setup checklist and guided tour with bank, payday, budget, alert, and MFA steps.
The checklist is resumable and dismissible through the existing `profiles.dashboard_prefs` JSON, with bounded server-derived completion state and keyboard-accessible controls.
Checklist 13.2 adds versioned release highlights with a per-user viewed marker in the same preferences JSON.
The new `onboardingTour` and `releaseHighlights` feature flags remain off.
No migration, production flag change, deployment, or merge occurred.
The remaining checklist workstreams are 12.2, 12.3, and 13.3 through 13.7.

## 2026-10-03: Checklist group 6, forecasting and owner attribution

Worktree: `/private/tmp/fundflow-planning-onboarding`, branch `feat/planning-onboarding-transparency`, based on PR #208 head `c11ff67f875f89ca0a5c2d51fd0b22d2c1b17c53`.
Forecasting now computes funded emergency and sinking-style goal balances from existing goals, account allocations, and progress events, subtracts them visibly from FIRE capital, and uses the same value when resolving the FIRE milestone.
The seeded Monte Carlo engine is reproducible and uses only user-entered return and volatility; its surface is gated by `forecastingMonteCarlo` and remains off.
Forecast charts show direct milestone markers, and the methodology disclosure imports the same FIRE and scenario-spread constants as the math.
Owner attribution is implemented as an accessible, stable-color dot for household account rows and dashboard transaction rows behind `ownerAttributionDots`, which remains off.
Focused forecasting, owner-dot, recent-activity, and account-row tests pass, with TypeScript and ESLint passing using the shared dependency installation.
Draft PR #209 is open; after the owner-dot accessibility correction, hosted checks pass and direct Sonar verification reports zero unresolved issues and zero hotspots awaiting review at the latest pushed head.
No migration, production flag change, deployment, or merge occurred for this worktree.
The next unfinished checklist workstreams are 12.2, 12.3, and 13.3 through 13.7.

## 2026-10-03: Checklist group 5, items 1.5, 2.4, 4.3, 8.3, and 8.4

Worktree: `/private/tmp/fundflow-review-lending`, branch `feat/review-lending-calculators`, based on PR #206's verified head `1879d369dc9a6d805a48463328609de7be77bda2`.
The grouped implementation is delivered as [draft PR #208](https://github.com/navaneethbv/FundFlow/pull/208), stacked on PR #206, and keeps `importUndo`, `explainableMatchSuggestions`, `weeklyReview`, `privateLending`, and `planningCalculators` disabled.

Guarded import undo records exact newly created transaction IDs and refuses to delete a batch when provenance is missing or later annotations, splits, links, receipts, goal events, recurring matches, rules, or reconciliations depend on it.
Explainable match suggestions add bounded amount, date, counterparty, and strategy evidence to duplicate, refund, and transfer candidates without changing their decision contracts.
Weekly review adds five owner-scoped checks, a Monday-keyed completion streak, and a progressive rail at `/review/weekly`.
Private lending adds owner-scoped lent and borrowed records, optional simple daily interest, interest-first payments, and balance-sheet receivable/payable adjustments.
Planning tools add editable rent-versus-buy, emergency-fund, and compound-interest scenarios, with emergency spend seeded from the canonical essential-spend history.

The three migrations were parsed and exercised against a disposable local PostgreSQL stand-in, including private-loan creation and payment allocation.
Focused unit checks passed, along with TypeScript, ESLint, a placeholder-environment production build, and graph refresh.
Docker is unavailable and this worktree is not linked to Supabase, so full RLS/Auth acceptance and browser journeys requiring signed-in data remain pending. PR #208 hosted checks and exact-head scanner confirmation now pass.
No production migration, deployment, merge, or feature-flag change was performed.

## 2026-10-02: Checklist 9.7 portfolio look-through

Worktree: `/private/tmp/fundflow-product-surfaces`, local branch `feat/portfolio-lookthrough`, pushed as continuation commit `a98759a` on PR #206's remote branch `feat/asset-investment-provenance`.
This continuation implements checklist 9.7, user-supplied portfolio look-through, on top of the 9.3 through 9.6 provenance work.
The new surface is release gated by `portfolioLookthrough`, which remains off.

The engine conserves constituent weights, uses stable keys rather than display names, merges direct holdings with manual fund constituents, reports covered and unknown value, and retains contributing holding IDs.
It exposes security, sector, and regional tables, a schematic world-map view with a table twin, source and as-of disclosure, and an editor for ETF, mutual-fund, tickerless, or otherwise configurable holdings.
No automated constituent feed or market-data provider was added.

The additive migration `20261005090000_portfolio_lookthrough.sql` adds the owner-scoped manual weights table and a service-only compare-and-swap RPC.
The migration was applied only to disposable PostgreSQL `adoption_group9_lookthrough_tmp`, cloned from `adoption_group8_verified`, and its save, strict date, duplicate-key, and reset assertions passed.
The migration remains unapplied to production.

Focused unit tests, the full unit suite, TypeScript, targeted ESLint, and four synthetic browser journeys at 375px and 1440px in both themes passed after the implementation.
The full unit suite initially caught missing privacy-blur hooks in the new currency cells; those cells now carry the existing `data-money` contract.
The browser journeys cover keyboard-accessible tables, conserving saves, conflict draft retention, axe, and overflow checks.
Hosted checks and exact-head Sonar/Codacy results for `a98759a` remain pending.
No merge, deployment, production migration, or flag change was performed.

## 2026-10-02: Group 8 asset and investment provenance

Worktree: `/private/tmp/fundflow-asset-investment-provenance`, branch `feat/asset-investment-provenance`.
Delivery: [draft PR #206](https://github.com/navaneethbv/FundFlow/pull/206), targeting PR #205's branch.
The primary checkout and its uncommitted plan/documentation changes were left untouched.
This group implements checklist items 9.3 through 9.6 under [the group contract](../superpowers/archive/specs/2026-10-03-asset-investment-provenance.md).
The branch was rebased onto PR #205's updated head `b0507e6`, which contains the now-merged PR #204 corrections.
No merge, production migration, manual deployment, or flag change was performed by this group.

Mortgage equity links existing owned property and liability accounts without writing computed equity into the balance sheet.
Historical exact-date observations override schedules; current equity retains the latest observed/manual balance, including lender credits, with separate property and loan capture dates.
Current account reads remain authoritative across the UTC/viewer-local date boundary; historical lookups still exclude future observations.
Fixed-rate principal-and-interest schedules exclude escrow and fees.
Basis annotations preserve provider data, identify manual/imported/estimated provenance, expire when quantity changes, and disclose value-weighted partial coverage.
The owner-account performance panel aligns TWR and annualized XIRR populations, rejects ambiguous flows and truncated reads, and handles Plaid's combined buy/contribution sign convention.
Tax buckets infer only recognized US subtypes, allow owner overrides, preserve unknowns, and feed included Forecasting capital without inventing tax rates.
Monotonic configuration versions prevent stale updates even across reset and recreation.
Takeout and backup include all three configuration tables; generic restore explicitly skips them pending validated owner-aware restore.

Migration and SQL assertions passed on disposable `adoption_group8_verified`, cloned from the prior verified fixture database.
The checks include actual repository RLS helpers for owner/MFA/revocation, but the local Auth schema stand-ins do not prove real Supabase Auth acceptance.
Synthetic browser journeys passed at 375px and 1440px in both themes, including keyboard saves, reloads, conflict draft retention, axe, and overflow checks.
Rebased local verification passed: lint, TypeScript, placeholder-environment production build, palette validation, and full coverage at 98.28% statements, 95.91% branches, 98.48% functions, and 99.49% lines.
The future-clock run at 2030-01-15 passed 544 unit files and 6,060 tests.
All four browser journeys passed again after the rebase.
Hosted checks and exact-head zero-issue scanner confirmation remain required before delivery.
Local logs are `/private/tmp/portfolio-*`; no production environment file was copied into the worktree.
Dependency freshness found only ESLint 10 and TypeScript 7 majors, deferred as separate toolchain migrations.
The dependency audit remains unchanged and reports zero vulnerabilities.

## 2026-10-02: PR checks and zero-issue follow-up

The full dependency audit failed on both PR #204 and PR #205 because the Next lint plugin pulled in unpatched `braces` through `fast-glob` and `micromatch`.
The correction replaces only the supported plugin version's glob dependency with a small adapter over the existing MIT-licensed `tinyglobby` library.
It preserves literal, absolute, relative, wildcard, brace, and Windows-separator directory matching, and regression tests exercise the actual installed Next lint rule.
The full high-severity audit gate is unchanged and local clean-install audits report zero vulnerabilities.
Remove the temporary override when an upstream plugin release no longer needs it.

PR #205 also had five unresolved Sonar findings despite a green quality gate.
Source fixes extract the typed-asset lookup and collection accumulation, validate FormData strings, use a native output element for the allocation warning, and materialize independent assets in bounded batches of four.
The API's authentication, owner scope, conflict response, and write contract remain unchanged.
No scanner rule or coverage threshold was suppressed or lowered.
Hosted results must be read at the pushed head; the earlier checkpoint below is historical.
No merge, production migration, manual deployment, or feature-flag change is part of this follow-up.

## 2026-10-02: Group 7 continuation

Worktree: `/private/tmp/fundflow-budgets-assets`, branch `feat/budgets-collections-assets`, based on main `3182370`.
The primary checkout's uncommitted work is preserved.
The six-item batch is 6.8, 7.1, 7.2, 7.3, 9.1, and 9.2.
The first four were already committed at `b36ee0d`; the continuation implements typed manual assets, growth history, provenance, purchase details, and ownership.
The API contract and design are in [the group spec](../superpowers/archive/specs/2026-10-03-budgets-collections-assets.md).
Growth uses completed anniversaries, month-end clamping, an optional later start, and a floor of zero.
Gross entered values remain in asset metadata/history; ordinary manual balances retain the entered owned share, and a security-invoker view supplies the latest owned estimate to financial readers.
Updates lock the account and compare versions; a database trigger protects history from legacy balance writers even when flags are off.

Review also corrected collection totals to use the canonical projection, refused truncated collection reads and unsupported currencies, fixed the 29-cent budget-move validation edge case, removed collection input-id collisions, and registered new configuration/history in takeout and backup.
Generic restore explicitly skips these financial tables until a validated restore path exists.
The form and aggregate surfaces disclose estimates; privacy-blur hooks cover history amounts.

All three group migrations are unapplied to production, and all six new flags remain off.
The linked production list was verified read-only from the primary checkout; the isolated worktree has no production link or environment file.
Local SQL uses a disposable PostgreSQL clone with synthetic Auth/Storage stand-ins and cannot establish full Supabase Auth acceptance.
Eight synthetic browser journeys passed across 375px and 1440px, light and dark, including keyboard use, reload, conflict retention, budget moves, wizard review, collection budgets, axe checks, and overflow checks.
Final local verification passed: lint, TypeScript, placeholder-environment production build, palette validation, 529 unit files and 5,898 tests at the current and 2030-01-15 clocks.
Coverage is 98.26% statements, 95.88% branches, 98.51% functions, and 99.47% lines, passing the unchanged repository thresholds.
The three group migrations plus prerequisite insight/rule migrations applied to disposable PostgreSQL `adoption_group7_verified`, cloned from the verified Group 2 fixture database.
Budget-move, provenance, manual-asset, and global RLS SQL assertions passed.
Graph refresh completed; its optional SQL parser is unavailable, so SQL verification comes from PostgreSQL assertions rather than graph extraction.
Logs are `/private/tmp/fundflow-group7-verified-*`, `/private/tmp/fundflow-group7-sql.log`, and `/private/tmp/fundflow-group7-browser.log`.
The batch is in [draft PR #205](https://github.com/navaneethbv/FundFlow/pull/205), with implementation commit `c7ef069`.
Hosted checks remain separate from these local results and are pending at handoff.

PR #204 remains open at `9d26de2` with the dependency audit as its only failed check.
The high advisory GHSA-vfj7-8cjw-p6xm affects development-only `braces` 3.0.3; no published patch exists, production-only audit passes, and the audit gate was not changed.
No merge, production migration, deployment, or flag change was performed.
Next feature work is 9.3 through 9.6 after this batch's review.

## 2026-10-02: PR #204 dependency audit correction

At `9d26de2`, all hosted checks except the full dependency audit passed, and Sonar's unresolved PR issue count was zero.
The audit failure was GHSA-vfj7-8cjw-p6xm in the Next lint plugin's development-only glob dependency chain.
No patched `braces` release exists, so a version-scoped override replaces the plugin's sole glob API with a small adapter over MIT-licensed `tinyglobby`.
Regression tests exercise the installed plugin's default, literal, relative, absolute, wildcard, brace, and Windows-separator root discovery and an actual Next lint violation.
The vulnerable packages are removed from the dependency tree, and the full audit gate remains unchanged.
See `tooling/next-lint-glob/README.md` for compatibility scope and the upstream-removal condition.
Refresh all hosted checks and Sonar's issue count at the pushed correction head before considering the PR ready.
The older implementation and rollout notes below are historical checkpoints, not a current production-state verification.
No merge, production migration, manual deployment, or feature-flag change is part of this follow-up.

## 2026-10-02: group 6 rules and transaction tools

The current grouped branch is `feat/rules-transaction-tools` in `/private/tmp/fundflow-rules-transaction-tools`, based on `feat/bills-membership-value`.
It implements items 5.4 to 5.6 and 6.5 to 6.7 in one review: Plaid category mappings, local Bayes suggestions, merchant directory and merge, projected ledger rows, the calendar heatmap, and quick add.
The grouped design is in [the group 6 spec](../superpowers/archive/specs/2026-10-02-rules-transactions.md).

The migration `20261002100000_rules_transactions_adoption.sql` adds the user-authored mapping and merchant alias tables, Bayes provenance, and the owner-scoped merge function.
It is unapplied to production.
All six new feature flags are default off.

The grouped review is [PR #204](https://github.com/navaneethbv/FundFlow/pull/204), against `feat/bills-membership-value`.
At `354f0b1`, CI, migration/RLS verification, Sonar's quality gate, preview and smoke checks passed; Sonar still listed five maintainability findings and Codacy failed with analyzer errors.
The corrective change extracts bounded query loading, column selection, pagination recovery, and merchant aggregation helpers; simplifies Bayes messages; applies the supplied review-refresh quick fix; and handles rejected budget-template, household and Bayes requests with user-visible errors.
Codacy's `security-node/detect-unhandled-async-errors` crash reproduced locally on the three reported files and the Bayes button.
All four now pass the same rule without disabling it.
The large-data QA script marks a failed journey before cleanup and rethrows the error to its existing outer handler; it was syntax-checked only and never executed against a database.

Local verification passed lint, typecheck, targeted regressions, the placeholder production build, palette validation and all 16 synthetic browser fixtures.
The full coverage run passed 517 test files and 5,649 tests, with 98.41% statements, 96.02% branches, 98.53% functions and 99.55% lines.
Twenty-two integration files and three credential-dependent tests were skipped; none of those results proves Supabase integration.
Corrective commit `a405b24` is pushed to PR #204.
Its hosted CI, migration/RLS verification, smoke tests, preview and Sonar quality gate passed.
Sonar reported one new helper-scope finding, fixed by moving the stateless result formatter outside the component.
The owner supplied Codacy's current log: the same rule crashes on manual-account creation and scheduled save, and Opengrep times out on the transaction page.
Both component files now pass the rule; ten additional regressions cover draft preservation, retry, cancellation errors and success.
The page's data loader and desktop row renderer were extracted with eleven byte-identical function bodies.
The local Opengrep rule run fell from 8.27 seconds with a partial-parse warning to 0.27 seconds without errors.
The [quality follow-up](../reviews/2026-10-02-transaction-tools-quality.md) records the evidence and 22 other pre-existing files that crash the same ESLint rule.
The owner's decision on that broader cleanup is pending; no changes to those additional files or rule suppression are included.
The signed-in Supabase journey and integration tests remain deferred under the disposable-target exception.
The migration remains unapplied to production and all six flags remain off.

Next step is to complete validation, push this correction to PR #204, and inspect its hosted checks.
If the broader scanner failure persists, follow the owner's requested cleanup scope before starting another feature checklist.
The owner's latest instruction is to start the next grouped checklist only after all PR checks pass.
Do not merge, apply production migrations, deploy, or enable flags without owner authorization.

## 2026-10-02: group 5 bills and membership value

The owner requested the next reference-adoption group as one PR of five or six features.
Group 5 implements items 3.4, 3.5, 3.6, 11.1, 11.2, and 11.3 on `feat/bills-membership-value` in `/private/tmp/fundflow-bills-membership`, based on `feat/data-quality-guidance` so the stack stays shallow.
The grouped design is in [the group 5 spec](../superpowers/archive/specs/2026-10-02-bills-membership-value.md).

Recurring now has a month-pulse summary, a gated paycheck view, confirmed price-change history, and a user-authored subscription quick-add catalog.
Settings now has gated user-maintained membership/card terms and a local anniversary-year value projection with measured, projected, subjective, baseline-card, membership, break-even, expiry, refund, transfer, partial-history, and stale-term handling.
The six flags are default off: `billsViews`, `recurringPriceHistory`, `subscriptionCatalog`, `membershipCardValueModel`, `membershipCardValueCalculation`, and `membershipTermsEntry`.
The new migrations `20261002090000_recurring_price_changes.sql` and `20261002091000_card_value_terms.sql` are additive and unapplied to production.

Local verification passed `npm run lint`, `npx tsc --noEmit`, `npm run test:unit` (509 files / 5,595 tests), `npm run test:coverage` (511 files / 5,600 tests, 98.40% statements, 96.00% branches, 98.50% functions, 99.55% lines), placeholder `npm run build`, `node scripts/validate_palette.js app/globals.css`, and `npm run test:ui` (16 synthetic fixtures including 375px and 1440px bills/membership journeys).
The signed-in Supabase browser journey and integration tests remain deferred under the approved disposable-target exception.
No migration, production flag, deployment, merge, or credential change was performed.
The grouped PR is [PR #203](https://github.com/navaneethbv/FundFlow/pull/203).
Wait for exact-head hosted checks and leave it unmerged.
## 2026-10-01: Group 4 implementation complete

Group 4 is implemented in `/private/tmp/fundflow-ledger-interactions` on `feat/ledger-interactions`, based on `feat/insights-rules-ledger` and grouped in [PR #202](https://github.com/navaneethbv/FundFlow/pull/202).
The batch contains items 6.2, 6.3, 6.4, 8.1, and 8.2.
The PR is open and all hosted checks pass at exact head `a375739`.

The batch adds keyboard ledger navigation, expanded bulk edits, conflict-aware single-row Undo toasts, a pure amortization engine, and a guarded loan detail schedule with a chart table twin.
All five flags remain off: `ledgerKeyboardNavigation`, `bulkEdit`, `undoToasts`, `amortizationEngine`, and `loanDetails`.
No migration was added, applied, or deployed.

Verification passed: lint, TypeScript, the full unit suite with 507 files and 5,665 tests, 96.00% global branch coverage, placeholder-environment production build, palette validation, graph refresh, and six responsive browser fixtures covering the existing Group 3 surfaces plus the new ledger interactions at 375px and desktop.
The signed-in Supabase browser journey and full integration tests remain deferred because no disposable target or Docker stack exists.
Do not merge, deploy, apply migrations, or flip flags without renewed authorization.

## 2026-10-01: Group 3 implementation complete

Group 3 is complete in `/private/tmp/fundflow-insights-rules` on `feat/insights-rules-ledger`, based on PR #198's `feat/import-foundation` branch.
The batch contains items 4.1, 4.2, 5.1, 5.2, 5.3, and 6.1 in [PR #200](https://github.com/navaneethbv/FundFlow/pull/200).
The PR is open against `feat/import-foundation` and is not merged.
No production migration was applied, no feature flag was flipped, and no production deployment was authorized.

The implementation adds eight opt-in insight generators and an explained priority feed, bounded compound rules with preserved legacy behavior, service-only atomic effects with run history and provenance, recategorization rule suggestions, and the desktop detail pane/mobile sheet.
Rule effects are carried through canonical projections, dashboard/export/weekly-report paths, and the ledger while preserving provider facts and manual overrides.
Six flags remain off: `insightGenerators`, `insightsFeed`, `compoundRules`, `ruleRunHistory`, `ruleSuggestions`, and `transactionDetails`.
The unapplied migrations are `20261001170000_insight_preferences.sql` and `20261001180000_compound_rules.sql`.

Verification completed: lint, TypeScript, 502 unit files with 5,638 tests, coverage at 98.40% statements, 96.07% branches, 98.66% functions and 99.52% lines, placeholder-environment production build, four responsive Playwright journeys at 375px and 1440px in light and dark themes, axe and no-overflow checks, palette validation, graph refresh, and local PostgreSQL migration/RLS/rule-effect regressions.
The browser fixture screenshots were inspected at both widths.
Full signed-in Supabase browser and integration acceptance remains deferred because no disposable target or Docker stack exists; the owner approved that exception.

The exact PR head is `dc58d93`.
Hosted CI, migration smoke-check, E2E smoke, SonarCloud, Codacy, CodeQL, Vercel, and commit checks are green at that head.
Sonar reports zero unresolved new issues for PR #200.
Do not merge, apply migrations, deploy, or flip flags without renewed authorization.

## 2026-10-01: group 3 implementation in progress

Worktree `/private/tmp/fundflow-insights-rules`, branch `feat/insights-rules-ledger`, based on PR #198 at `a2eef7e` for raw descriptors and import hooks.
No group 3 commits, push, PR, merge, deployment, or production database changes yet.
The primary checkout's unrelated uncommitted work is preserved.
Group scope is 4.1, 4.2, 5.1, 5.2, 5.3, 6.1 in one PR.
Contracts and checklist: `docs/superpowers/archive/specs/2026-10-01-insights-rules-ledger.md`.

Implemented locally: eight pure insight generators, opt-in preferences and priority feed; bounded compound rule evaluator/editor; service-only atomic rule materialization and history; manual-category rule suggestions; responsive transaction details.
All six flags default off.
Two unapplied migrations are `20261001170000_insight_preferences.sql` and `20261001180000_compound_rules.sql`.
Rule effects are separate annotation JSON, preserving provider facts and user-authored overrides.
SQL checks passed on fresh local PostgreSQL `adoption_group3_v2` at localhost:55439 using Auth/Storage stand-ins.
The SQL regression proves owner isolation, preserved annotations, forbidden direct writes, and stale-write refusal.
Original rule fixtures are run against both legacy and converted-group evaluators.
Focused route/service/generator suites passed except an async error-boundary issue fixed with `return await saveRule` and awaiting its rerun.

Next: finish cross-surface effect verification, browser fixtures at 375px/desktop with keyboard, coverage and full local checks, graph refresh, self-review, then one PR targeting `feat/import-foundation` with six checklist items.
Full signed-in Supabase journeys remain deferred by owner authorization; never load primary `.env.local` into tests.
Current logs: `/private/tmp/group3-*.log`.
Reference clones remain `/private/tmp/fundflow-reference-*` until the entire program ends.
Push only with verified explicit `HEAD:refs/heads/feat/insights-rules-ledger` refspec, first dry run.

## 2026-10-01: group 2, six data-quality and spending-guidance features

The owner deferred merging PR #198 and requested the next five or six features in one checklist and PR.
Group 2 implements items 2.1, 2.2, 2.3, 3.1, 3.2, and 3.3 on `feat/data-quality-guidance` in `/private/tmp/fundflow-balance-quality`, based independently on main `a19a0a6`.
The primary checkout's unrelated dirty files remain untouched.
PR #198 is ready at `a2eef7e`, with its merge and prerequisite production migrations deferred.
No admin exception applies to either PR; the earlier exception applied only to corrective PR #191.

Implemented: owner-only balance-quality reviews and stale-history overlays; consolidated connection health; protected observed/manual/estimated account history; three-period paycheck funding; explicitly confirmed payday settings; a separate monthly budget daily allowance.
The implementation checklist, contracts, references, and adaptations are in [the group spec](../superpowers/archive/specs/2026-10-01-data-quality-guidance.md) and [the adoption plan](../superpowers/archive/plans/2026-10-01-reference-repo-feature-adoption.md).
All six feature flags default off, new pages/handlers are gated, and processing skips when disabled.
Three new SQL migrations exist only in the branch and disposable local verification database, not production.
No user data rewrite or dependency upgrade is included.

Pinned reference reads for this group: Tallyo balance review/connection UI, Sure connection status/paycheck model and view, personal-finance-tracker payday/allowance, and KevFin observation precedence.
Clones live under `/private/tmp/fundflow-reference-*` outside the repository and remain until the full program ends.
No restricted reference code, text, fixtures, assets, rates, or visual styling was copied.

Verification checkpoint: all 92 migrations apply on a fresh local PostgreSQL 17 database `adoption_group2` at 127.0.0.1:55439 using Auth/Storage schema stand-ins.
RLS, balance decisions, provenance guards, and payday owner-policy SQL assertions pass.
The production build passes with CI's non-secret public placeholders; lint and typecheck pass.
Four component browser journeys pass at 375px/1440px in light/dark themes, with keyboard mutations, suggestion confirmation, source table, axe checks and no page overflow.
Final local verification passes: 505 unit files and 5,566 tests at current and future clocks, with 98.40% statements, 96.03% branches, 98.40% functions, and 99.51% lines.
Additional provider-bill exclusion coverage passes separately at both clocks.
An earlier coverage shortfall and server-rendered estimate-title issue were fixed; thresholds were not changed.
The owner-approved signed-in Supabase/browser deferral remains in effect; never point tests at the production-linked database or primary `.env.local`.
[PR #199](https://github.com/navaneethbv/FundFlow/pull/199) is open with all six checklist items and explicit verification limits.
Implementation commit: `9b27f90`; topic branch was pushed using only `HEAD:refs/heads/feat/data-quality-guidance`.
Hosted Supabase migration/RLS checks, security analysis, preview and smoke tests passed at `f8841ca`; the longer CI job was still running when the follow-up was prepared.
Sonar's quality gate passed but listed eight maintainability findings, so a follow-up extracts the new guidance/selection logic, replaces nested presentation ternaries, simplifies nullable guards, and makes the payday loop condition explicit.
The follow-up passes typecheck, lint, 73 focused tests, and four browser fixtures; full coverage/build and the final hosted scan are rerun before handoff.
Verify the current PR head before any future rollout; no merge is authorized by this record.
Do not merge, deploy, enable flags, or apply production migrations.

## 2026-10-01: monthly backup configuration failure

[Scheduled run 36890240774](https://github.com/navaneethbv/FundFlow/actions/runs/36890240774) failed after the production endpoint returned `{"ok":false,"error":"BACKUP_ENC_KEY not configured"}`.
The September run `33517089930` returned the same error; this predates the token lifecycle fix.
Read-only `vercel env ls` for `navaneethbv/fund-flow` confirmed no `BACKUP_ENC_KEY` in any listed environment, and `.env.local` also lacks it.
The route correctly stops before collecting financial data or sending backup attachments when the key is absent.
The environment template and active setup documentation omitted this prerequisite; `.env.example` and README now document it, recovery-key retention, redeployment, and the real email side effect of a manual retry.
The existing four focused backup suites passed all 43 tests, including the missing-key refusal, archive round trips, restore-script compatibility, and delivery journal behavior.

The user then authorized configuration, redeployment of the existing live version, and a backup retry.
A new dedicated 32-byte backup key is configured as a Production-only Secret in `navaneethbv/fund-flow`.
Its local recovery copy is `~/.config/fundflow/secrets/production-backup-key` with mode `0600` in a `0700` directory; retain it in a password manager before removing that file.
The key was never printed, committed, or added to GitHub Actions.
A synthetic archive encrypted with the key decrypted correctly using the independent restore script.
Read-only migration verification confirmed both backup-journal migrations (`20260905110000`, `20260905120000`) were already applied.

Redeployed the existing live deployment `dpl_3mS4bYQd4GkVYu1ctbboZMe1YDTW` as `dpl_8E7q4qw5iZGCU5Js17x57nEENoe8`, which reached READY and owns `fund-flow-swart.vercel.app`.
The local `fix/repository-review-remediation` branch was not deployed.
[Manual backup run 36893458489](https://github.com/navaneethbv/FundFlow/actions/runs/36893458489) reached the configured route and returned HTTP 207: 29 users, 1 sent, 0 skipped, 28 failed.
Runtime logs account for all 28 failures: 1 SMTP 550 rejection from the test sender's owner-only restriction and 27 from invalid reserved-domain test recipients.
The job remains failed for these delivery errors; the missing-key failure is resolved.
The successful result records SMTP acceptance and a delivery-journal completion, not independent inbox receipt or decryption of the real attachment.
Do not blindly retry or clear the 28 uncertain-delivery records; reconcile them before any authorized retry.
Remaining work is a verified sender domain and `SMTP_FROM` for real recipients, plus explicit review of test accounts without automatic deletion or silent exclusion.
No git push or live migration was performed.
Dependency freshness was checked; unrelated available dependency updates were left out of the incident fix.

## 2026-10-01: PR #198 scanner follow-up

The five actionable findings are refactored: explicit CSV scanner advancement, extracted preview date-order parsing, derived optional profile name instead of boolean-selector arguments, and export setup before tests.
The sixth finding, S9382 on sequential page writes, is a documented line-specific false positive: overlapping page writes can replace or remove the same rows out of order.
A new regression holds the first page write open and proves no second request or cursor completion occurs until that write finishes.
An additional CSV fixture covers escaped quote pairs with embedded newlines and following physical error locations.
Local lint, typecheck, 496 suites / 5,534 tests, coverage gates, eight isolated browser fixtures, diff review, and graph refresh passed.
Coverage: 98.46% statements, 96.11% branches, 98.60% functions, 99.57% lines.
Hosted checks and the Sonar issue list must be refreshed after pushing this follow-up.
No migration, production change, merge, or flag flip was performed.
Group 2 remains preserved in `/private/tmp/fundflow-balance-quality` while this review is addressed.

## 2026-10-01: current grouped delivery checkpoint

The owner requested five or six features per PR, superseding the earlier per-item branch/PR rule.
Current worktree: `/private/tmp/fundflow-import-foundation`, branch `feat/import-foundation`, from restored main `a19a0a6`.
Items 0.1, 0.3, and 1.1 through 1.4 are combined locally by merging their topic branches; no feature was merged to main.
The six individual PRs #192 through #197 are closed as superseded by PR #198.
The earlier per-item sections below retain their original evidence; their branch/stack directions are superseded by this checkpoint and the updated plan.
All four new import flags remain off, and all four program migrations remain unapplied to production.
Signed-in browser/integration acceptance and the local build exception remain as previously approved.
The primary checkout and its unrelated uncommitted edits are preserved.
Combined validation passed: lint/types, 496 suites / 5,532 tests, coverage gates (98.46% statements, 96.11% branches, 98.60% functions, 99.57% lines), eight browser fixtures, and all three SQL regressions plus RLS checks.
`graphify update .` completed with the previously documented optional SQL-parser limitation.
The grouped review is PR #198: https://github.com/navaneethbv/FundFlow/pull/198.
All hosted checks passed at `643eda8`, including build, migration/RLS, security/static analysis, preview, and smoke tests.
Next: continue group 2 on `feat/data-quality-guidance` in `/private/tmp/fundflow-balance-quality`; no separate item PRs.
Group 2 will contain 2.1, 2.2, 2.3, 3.1, 3.2, and 3.3.

## 2026-10-01: reference adoption program, item 0.1

Implementation worktree: `/private/tmp/fundflow-pending-annotations`, branch `fix/pending-annotation-preservation`, based on restored `origin/main` at `a19a0a6`.
The primary checkout's unrelated uncommitted backup incident edits remain untouched.
The plan, comparison report and implementation prompt are included with this branch so future clones can resume.
Item 0.1 reproduces annotation loss and queues provider removals until the complete update chain arrives.
An owner/item-scoped service-only RPC carries annotations and related state before deleting pending rows atomically; conflicts refuse without losing data.
See the plan's execution checklist for review-state semantics and deferred program items.
The owner selected Option B: signed-in browser and full Supabase integration acceptance are deferred until an isolated target is supplied.
Verification: all 490 unit suites / 5,423 tests passed; coverage gates passed (98.43% statements, 96.10% branches, 98.58% functions, 99.57% lines).
Lint, type checking, palette validation, the rollback-only pending carryover SQL regression and `scripts/check-rls.sql` passed.
The regression first failed against the old deletion behavior with `Pending annotation, tags and override were lost`.
Local production build is not verified: Turbopack cannot bind its worker port in the execution environment; the Webpack fallback fails on the unchanged `node:crypto` import from `lib/planning.ts` into `WhatIfPanel`.
An initial test run using a symlinked dependency directory was invalidated by module identity failures; all reported passing tests are from the clean copied dependency directory.
`graphify update .` completed; SQL extraction reported its optional parser missing.
The owner authorized hosted build verification and continued program work.
An attempted feature push on the previous branch unexpectedly updated `main`, which automatically deployed `1ffe379`.
After explicit owner approval, production was rolled back to `dpl_8E7q4qw5iZGCU5Js17x57nEENoe8`, and corrective PR #191 restored the exact prior tree at merge `a19a0a6` after all checks passed.
The normal merge was policy-blocked; the owner granted an administrator exception for PR #191 only.
No database migration or feature-flag change occurred.
The implementation was then replayed onto this non-tracking feature branch for review.
Every future branch push must name both source and destination explicitly and be checked with a dry run.
PR #192 hosted checks passed at `43fe6bc`; PR #193 hosted checks passed at `155934c`.
Item 0.2 was not reproduced and was skipped with evidence in the plan.
Item 1.1 is draft PR #194 from `/private/tmp/fundflow-import-profiles`, branch `feat/import-profiles`, with hosted checks pending.
PR #194 passed hosted checks at `6820c96`; PR #195 passed emitted hosted checks at `2cf0f7d`.
Current item 1.3 is uncommitted on `ui/import-wizard` in `/private/tmp/fundflow-import-wizard`; its handoff records changed files and pending full verification.
The wizard is the third branch in the import stack.
Next: finish the wizard PR, then 1.4 from a shallow base while retaining all default-off flags and deferred signed-in acceptance.
Temporary Sure reference clone: `/private/tmp/fundflow-reference-sure`, pinned to `97fa8a2eda5df778abcccb2a08a643d8004907c4`.
Keep it until the program ends; do not delete implementation worktrees or reset the primary checkout.

Last updated: 2026-10-01. Read this first to resume.

## 2026-10-01: reference adoption item 0.3

Branch `fix/plaid-original-description`, worktree `/private/tmp/fundflow-original-description`, starts at restored main `a19a0a6` with no upstream tracking.
Routine sync and bounded repair request Plaid's optional original descriptor and store it in nullable `transactions.original_description`.
The existing merchant/name behavior is unchanged; the descriptor is not added to exports, archive selections or AI payloads.
Failing request-contract regressions reproduced the omission before the fix.
All 490 unit suites / 5,425 tests passed, then the final four focused suites passed 84 tests including the added absent-descriptor case.
Lint, typecheck, the additive migration and RLS checks passed locally; graph refresh completed.
Hosted production builds are used under the owner's approved local build exception.
Signed-in browser and full Supabase integration acceptance remain deferred under Option B until a disposable target exists.
Migration `20261001110000_transaction_original_description.sql` remains unapplied to production and must precede deployment of this unflagged defect fix.
No migration, deployment or merge is authorized for this feature branch.
The central program checklist is maintained in the plan on PR #192's branch until that document reaches main.
All pushes must use an explicit source:destination branch refspec, verified first with a dry run.

Last updated: 2026-09-30. Read this first to resume.

Last updated: 2026-10-01. Read this first to resume.

## 2026-10-01: reference adoption 1.3, import wizard

Current worktree `/private/tmp/fundflow-import-wizard`, branch `ui/import-wizard`, based on PR #195 (`feat/import-preflight`) at `2cf0f7d`.
This is the third branch in the saved-layout/import stack; do not add a fourth dependent branch before earlier PRs merge.
PR #194 passed all hosted checks at `6820c96`; all emitted #195 checks passed at `2cf0f7d`.
The pinned personal-finance-tracker dropzone, mapping wizard, and preview were read for interaction behavior.
FundFlow already implements column naming, samples, date/sign settings, duplicate review, and explicit commit in `ImportReviewSection.tsx`; those surfaces are reused.

New default-off `importWizard` adds a page-wide file drop listener only while the Data import section is mounted, native keyboard file selection, four visible steps, focus transitions to mapping/review/completion, and stale-preview clearing when files or parsing settings change.
`components/settings/ImportWizard.tsx` contains the scoped drop hook and progress list.
`components/ui/Input.tsx` accepts the standard React 19 input ref prop so the shared primitive supports dropped-file selection and focus.
No route or migration is added by this item.

A browser test first failed on the absent progress indicator before implementation.
Initial four browser fixtures passed for mobile/desktop and both themes; expanded fixtures now exercise drop, manual mapping focus, replacement/cleared files, sign explanation, and off-state event behavior.
Full coverage passed 495 suites / 5,509 tests at 98.46% statements, 96.10% branches, 98.60% functions, and 99.57% lines.
Final expanded browser fixtures, lint, and typecheck passed; logs are `/private/tmp/fundflow-wizard-{browser,lint,types}.log`.
The browser checks cover mapping/review/completion focus, drop and keyboard file selection, clearing stale batches after file/sign changes, disabled-feature event behavior, overflow, and axe checks including diagnostic errors.
The signed-in journey remains deferred with owner approval; these are isolated component fixtures with mocked HTTP.

Next: finish verification, update the graph, review the diff, open a draft PR against `feat/import-preflight` using an explicit source/destination push refspec, record the item in the canonical plan on PR #192, then work on item 1.4 from an appropriately shallow base.
Preserve all existing worktrees and the primary checkout's original dirty files.

## 2026-10-01: reference adoption 1.2, import diagnostics

Current worktree `/private/tmp/fundflow-import-preflight`, branch `feat/import-preflight`, based on saved-layout PR #194 at `6820c96`.
Open the PR against `feat/import-profiles`, documenting the dependency; no merge is authorized.
PR #194 passed all hosted checks, including build, migrations, security and quality gates, at that exact base.
Its temporary reference source is `/private/tmp/fundflow-reference-pft`; this item reads Sure's preflight behavior from `/private/tmp/fundflow-reference-sure` at the plan pin, without copying code or text.

New `lib/import-preflight.ts` reports bank CSV delimiter/header problems, physical row positions, invalid or ambiguous dates, numeric format/range problems, competing debit/credit amounts, malformed quoting, and duplicate normalized rows.
`POST /api/import/preflight` is cookie-authenticated, rate-limited, body-bounded, and audited with counts only; it stages no financial data and accepts no API tokens.
Both `importPreflight` and its `importProfiles` prerequisite must be enabled; both stay off by default.
Settings checks CSV files before preview staging and shows a keyboard-accessible diagnostic table; dedicated OFX/application-export parsers keep their existing validation path.
No new migration is needed for 1.2.

Validation: lint, typecheck, all 495 unit suites / 5,509 tests, and four Chromium fixtures at 375px/1440px in both themes passed.
Final coverage: 98.46% statements, 96.10% branches, 98.60% functions, and 99.57% lines.
The final focused run passed 35 tests, including the encoded multipart body still asserting 413 after a File-serializer race invalidated an earlier run.
Only `/private/tmp/fundflow-preflight-coverage-verified.log` records the accepted full run; the earlier `coverage-final` log contains the invalidated serializer rejection.
The diagnostic/API edge suite covers physical line numbers, quoted and escaped newlines, amount grouping and range, duplicate warnings, row limits, disabled flags, authentication, rate limiting, and body bounds.
Signed-in browser journeys and full Supabase integration remain deferred with owner approval; no production credentials or database are used.

Next: commit and push only `HEAD:refs/heads/feat/import-preflight` after a dry run, open a draft PR against `feat/import-profiles`, verify hosted checks, and record 1.2 in the canonical plan on PR #192.
Then continue 1.3, keeping the stack at most three branches deep.
The user's dirty primary checkout remains preserved; never reset, clean, stash, or overwrite it.

## 2026-10-01: reference adoption 1.1, saved import layouts

Worktree `/private/tmp/fundflow-import-profiles`, branch `feat/import-profiles`, based on restored main `a19a0a6`.
The owner-authorized corrective PR #191 is merged; feature PRs #192 and #193 remain separate and unmerged.
Always push an explicit `HEAD:refs/heads/<topic>` refspec after a dry run.
An earlier upstream-tracking push accidentally updated main; the rollback and PR #191 restored it, and its administrator exception applies to #191 only.

`lib/import-profiles.ts` validates ordered normalized header signatures, column positions, date order, amount conventions, and up to 20 logical leading records.
`lib/import-profile-preview.ts` reads profiles through the cookie client with an explicit owner filter, auto-selects a unique match, and asks the user to resolve multiple matches.
Existing specialized OFX/Mint/Monarch/YNAB importers retain their semantics.
The preview route stores a layout snapshot; the commit route saves it through a service-only owner-scoped RPC after a durable import, reporting a warning if saving fails.
Settings exposes layout choice and optional naming only under the default-off `importProfiles` flag.
The additive migration grants authenticated SELECT with ownership, MFA, and revocation gates, with no client write grants.

Validation: lint and typecheck passed; the full unit coverage run passed 492 suites / 5,472 tests before two additional route integration unit cases also passed.
Coverage was 98.44% statements, 96.09% branches, 98.59% functions, and 99.57% lines.
The migration, committed-only save, empty-import refusal, name/quota guards, owner isolation, and `scripts/check-rls.sql` passed on isolated local PostgreSQL with Auth/Storage stand-ins.
All four browser fixtures passed; they use mocked HTTP responses and no app server or database; they test the real component at 375px and 1440px in both themes, keyboard interaction, overflow, and axe checks.
The signed-in journey and full Supabase integration remain deferred with owner approval.
Local production builds remain blocked by the previously documented sandbox worker-port and existing Webpack client-crypto issue; hosted CI is the build gate, as authorized.
No production migration, flag flip, or feature merge was performed for this item.

Next: open the focused draft PR, record its number in the canonical plan on `fix/pending-annotation-preservation`, and continue item 1.2.
The untracked plan/report/prompt copies in this worktree are reference copies; do not commit them into this independent PR.

Last updated: 2026-09-30. Read this first to resume.

## 2026-09-30: preserve integration tokens across sign-out

Fixed the P2-4 logout regression on `fix/security-ui-memory` from `9f4e117`.
Before editing, `supabase migration list --linked` succeeded and showed empty remote entries for all three `2026100105*` migrations, plus the two `2026090804*`/`2026090805*` transaction-review migrations.
This agreed with the prior local-only handoff; no other applied environment was identified.
Edited the unapplied `20261001052000_api_token_lifecycle.sql` in place, removing only the `auth.sessions` deletion trigger and its function branch.
Password-change and verified-MFA-removal triggers, expiry, grants, and no-reactivation protections are unchanged.
API/calendar tokens survive sign-out and expired-session cleanup, including deletion of the final session.
They become unusable on password change, verified MFA factor removal, expiry, or explicit per-token revoke in Settings.
Logout behavior is unchanged, including its default global scope.
A dedicated "revoke all integrations" or "sign out of all devices" action does not exist yet and remains deferred in TODO.

The SQL regression covers one-device, final-session, and all-session deletion for both token types, plus password/MFA revocation and other-user isolation.
It failed against the original migration with `Final-session logout revoked API token`.
All 89 migrations, including the corrected lifecycle migration, then applied to a fresh local PostgreSQL 17.11 database with minimal Auth/Storage schema stand-ins.
Both `scripts/check-rls.sql` and `scripts/check-review-remediation.sql` passed with `ON_ERROR_STOP=1`; the lifecycle fixtures rolled back.
The workflow still runs the lifecycle script immediately after the RLS script.
This is database-level evidence, not real Supabase Auth or Storage service acceptance; Docker is unavailable.

Verification logs are in `/tmp/fundflow-token-signout-check/`.
Lint, `npx tsc --noEmit`, the production Turbopack build, palette validation, and `npm audit --audit-level=high` passed; audit reported `found 0 vulnerabilities`.
`SUPABASE_SECRET_KEY= npm run test:unit` and `TEST_SYSTEM_TIME=2030-01-15T12:00:00Z npm run test:unit` each passed 490 files and 5,423 tests.
`SUPABASE_SECRET_KEY= npx vitest run tests/unit scripts --coverage` passed 491 files and 5,424 tests, with unchanged gates: 98.43% statements, 96.11% branches, 98.57% functions, and 99.57% lines.
Dependency freshness found minor icon updates, a sharp patch, and ESLint/TypeScript majors; all remain outside this focused regression fix.
No integration tests, pushes, deployments, or live migration writes were performed.

Remaining: apply the three `2026100105*` migrations to an approved disposable full Supabase environment and run real Auth password-change, verified-MFA-removal, and logout checks.
Hosted checks and production rollout remain unverified and unauthorized in this task.

## 2026-09-30: repository review remediation, local only

The [review and finding status](../reviews/2026-09-30-repository-review.md#implementation-status-2026-09-30-local-work) records every fixed, deferred, and not-reproduced item.
Work remains on `fix/security-ui-memory`, starting at `b86d84b`, in focused local commits.
No push, PR, deployment, live migration, or production Auth configuration change was performed.
The user explicitly deferred the signup allowlist hook; local signup remains enabled and production signup configuration is unverified.

Implemented deterministic and future-clock CI tests, patched dependencies, first-sync and pending/posting alert protections, cancellation-date checks, batched notification writes, iOS detection and session-owned login alerts, dashboard invalidation, viewer-date reporting, operational retention, fail-closed Plaid/calendar budgets, bounded provider calls, token expiry and fresh step-up, confirmed household acceptance, and validated login return paths.
Small model/payload and feature documentation updates are included.
Revoked session records and exact alert dedupe subjects deliberately survive retention to preserve security and replay barriers.

Local verification: 5,424 coverage tests passed; the unchanged coverage gates passed at 98.43 percent statements, 96.11 percent branches, 98.57 percent functions, and 99.57 percent lines.
The 2030 clock run passed all 5,423 unit tests; 23 focused tests also passed after the final notification database-column mapping fix.
Lint, TypeScript, palette validation, and dependency audit passed; the audit reports zero vulnerabilities.
Five Chromium checks passed, covering the token component at 375/1440 pixels in both themes with keyboard and accessibility checks, plus the real signed-out invitation redirect.
The component checks use synthetic responses and do not prove authenticated persistence.

Production build verification is blocked: Turbopack reports `creating new process -> binding to a port -> Operation not permitted (os error 1)` even after escalation.
The webpack fallback reports an existing `node:crypto` import from the planning dependency chain reaching a client bundle.
The development server compiled the login page successfully.
No approved disposable Supabase target or local Docker stack was available, so database integration, RLS, real Auth lifecycle, and authenticated confirmation-page acceptance remain unverified.
The new rollback-only `scripts/check-review-remediation.sql` is wired into migration CI but has not run locally.

Before deployment, validate all three `2026100105*` migrations against a disposable database, including `scripts/check-rls.sql`, the new lifecycle smoke script, and real Auth password/MFA/logout behavior (password changes and verified MFA removal revoke tokens; logout preserves them).
Have the owner apply the validated migrations before dependent application code.
Hosted checks have not run for these local commits.
Credit utilization, external error monitoring, broader integration coverage, and the larger P3 findings remain follow-ups described in the review and TODO.

## 2026-09-26: local security, UI, and memory improvements

The user requested a repository review and fixes covering security, UI, shortcomings, and memory efficiency.
Work started from a clean `test/expand-code-coverage` checkout at `66f96bf`; publication uses `fix/security-ui-memory` rebased onto current `main` at `c3e7828`.
The [review and verification record](../reviews/2026-09-26-security-ui-memory.md) owns the findings, API limits, memory measurements, checks, and remaining acceptance limits.
Implemented bounded request parsing, bounded dashboard retention and unambiguous cache keys, AI input/quota fixes, command-palette keyboard visibility, enforced isolated browser-test targets, deterministic scheduling tests, and patch dependency refreshes.
Local verification passed: 5,390 tests, the unchanged coverage gates (96.18 percent branches), six component browser checks, six signed-out production-build smoke checks, lint, typecheck, production build, palette validation, and dependency audit with zero vulnerabilities.
Database integration and authenticated acceptance were not run against live data; the review record states the skips and required isolated environment.
No migrations or live-data writes were performed.
The user authorized a pull request; hosted checks and deployment remain separate from local validation.

## 2026-09-24: repository review and UI polish

The user asked for a bug/consistency review and a page-by-page UI pass.
Every authenticated page was rendered against a local `supabase start` stack with the demo dataset, at 1440px and 390px in both themes.
- **Local stack sign-in (bug).** The CSP hardcoded `https://` for the Supabase host, so a plain-http loopback URL (the `supabase start` path `docker-compose.selfhost.yml` documents) could never sign in. `supabaseConnectSources()` in `proxy.ts` now allows http/ws for loopback hosts only and omits `upgrade-insecure-requests` there; hosted projects are unchanged.
- **414 on `.in()` lists (bug).** 250-UUID chunks built ~9.3KB request lines, over the 8KB nginx/Kong default in front of a self-hosted or local stack, so Cash Flow, Budget, Forecasting, Advice, Wrapped, and Goals/Dashboard failed there. `lib/postgrest-limits.ts` owns one `IN_FILTER_CHUNK_SIZE` (150) used by every URL `.in()` list. The dashboard's month split read was unchunked and ignored its error (silently dropping splits from category totals); it is now chunked and throws. The scheduled-promotion status update is chunked too.
- **Forecast axis (bug).** Ticks were nice steps offset from the raw minimum ($4K / -$6K / -$16K); `niceTickRange()` puts every tick on a round multiple and always includes zero.
- **Review prompts.** Duplicate-charge and large-transaction messages now name the amount and day; separate days used to render as identical repeated lines.
- **UI consistency.** Dates and table headers no longer use Geist Mono (tabular sans figures instead); `titleCase` keeps joining words lowercase ("Food and Drink"); shared `RouteErrorView` for all four error boundaries; tighter sidebar so all nav fits at 900px; lone "Mine" scope switch hidden without a household (Budget, Recurring, matching Debt); Title Case page names (Debt Payoff, Receipt Inbox); sentence-case buttons; formatted dates instead of raw ISO/month keys; milestone badges read "Net worth"/"Emergency fund" without danger red; share percentages at one decimal; capped chart width so axis text no longer doubles in size; 404 page, admin header, login dividers.
- Dependencies: patch/minor bumps applied. ESLint 10 and TypeScript 7 majors skipped (toolchain risk, `eslint-config-next` pairing).

Follow-up the same day: a high-volume pass (23k-transaction user) and ten light plus ten dark colour palettes.
The [review record](../reviews/2026-09-24-ui-volume-and-themes.md) owns the details: bugs, volume findings, palette design and guard rails, and what is left.
Settings → Display preferences were saved but never applied; they now are.

## 2026-09-21: unauthenticated webhook body limit

A security review found that `/api/plaid/webhook` buffered the complete request
body before signature verification. The route now rejects declared and streamed
bodies above 256 KiB with HTTP 413, before parsing, signature-key lookup, or any
item-scoped work. Regression tests cover both `Content-Length` and chunked-body
bypasses. The focused webhook suites and typecheck passed. The dependency
freshness and vulnerability registry checks were unavailable because this
environment received HTTP 403 from npm; the full unit run and lint process were
terminated by the environment without diagnostics, and `graphify` was not
installed.
Before merging PR #181, the full unit suite, lint, typecheck, and hosted CI passed.

## 2026-09-08: PR #166 review remediation

The user requested fixes and a push after the [plan-conformance review](../reviews/2026-09-08-pr166-review.md).
Work was isolated from the changing main checkout and incorporates the incoming coverage commit `6c4d125`.
All six review findings have implementation fixes; the [verification record](../testing/pr166-verification.md) owns the detailed behavior, regression evidence, performance measurements and remaining gates.
The feature remains disabled, and no production schema or records were changed.
The new additive text-version migration must accompany the original review migration before enablement.
Full Supabase Auth and production read-only acceptance remain distinct from the successful local browser-shim and PostgreSQL checks.

## 2026-09-08: persistent transaction review implementation

The user requested implementation of the approved [transaction review plan](../superpowers/archive/plans/2026-09-07-transaction-review-implementation-plan.md).
Implemented, reviewed against the plan, and folded into PR #166 on branch `docs/transaction-review-plan` (the plan and its implementation ship together).
- **Database (`supabase/migrations/20260908040000_transaction_review_state.sql`):**
  - Created `transaction_review_states` table with composite foreign key `(user_id, transaction_id)`, unique constraint, check constraints (`status IN ('needs_review', 'reviewed')`, `version > 0`, `reviewed_at` non-null iff reviewed), and RLS gating on `user_id = auth.uid()` plus `private.session_not_revoked()` and `private.mfa_satisfied()`.
  - Added insert and update triggers (private, `SECURITY DEFINER`, empty search path, no callable grant) that initialize every inserted transaction to `needs_review` and reopen with an incremented version when a material fact tuple changes (`amount`, `date`, `account_id`, `manual_account_id`, `iso_currency_code`, `merchant_name`, `name`, `pfc_primary`, `pfc_detailed`, `pending`, `source`); timestamp-only updates are preserved, and a material change with no review row rolls the source write back.
  - Backfilled all existing transactions into `needs_review` under a bounded `lock_timeout`, then asserted every transaction has exactly one owner-matching review row before commit.
  - Created `transaction_review_ledger` view with `security_invoker = true`.
  - Created atomic RPC `set_transaction_review_state_atomic` with strict compare-and-set versioning, batch validation, conflict handling (`40001` / `REVIEW_STATE_CHANGED`), and audit payload return.
  - Added SQL test harness `scripts/check-transaction-review.sql` and registered it in `.github/workflows/migration-check.yml`.
- **API & Audit:**
  - Added `transactionReview` flag in `lib/feature-flags.ts` (default: `false`).
  - Registered `transaction_reviewed` and `transaction_review_reopened` audit actions in `lib/audit.ts`.
  - Created validation and helper module `lib/transaction-review.ts`.
  - Created route handler `app/api/transactions/review/route.ts` with feature gating, authentication, 120/hr rate limiting, byte size enforcement, payload schema validation, error code mapping (404 for P0002, 409 for 40001/REVIEW_STATE_CHANGED, 400 for 22023), audit logging, and `Cache-Control: no-store`.
- **Ledger Query & Projection:**
  - Updated `lib/ledger-query.ts` to parse, serialize, and preserve `review` query parameter (`all`, `needs_review`, `reviewed`).
  - Extended `lib/ledger-projection.ts` and `components/transactions/MobileLedgerList.tsx` interfaces with review state and eligibility fields.
- **UI Components:**
  - Created `components/transactions/TransactionReviewProvider.tsx`, `TransactionReviewStatus.tsx`, and `TransactionReviewControls.tsx`.
  - Updated `components/transactions/TableToolbar.tsx`, `components/transactions/TransactionQueryControls.tsx`, `components/transactions/MobileLedgerList.tsx`, and `app/transactions/page.tsx` for desktop and mobile review actions, bulk operations, review status filtering tabs, and global review queue summary counter.
- **Lifecycle & Governance:**
  - Registered `transaction_review_states` in `USER_DATA_TABLES` (`lib/user-data.ts`) with deterministic `transaction_id` ordering.
  - Added explicit skip guard in `lib/restore.ts`.
  - Re-exported `Check` and `RotateCcw` in `components/ui/icons.tsx`.
  - Updated `docs/ARCHITECTURE.md` and `docs/TODO.md`.
- **Verification:**
  - Added unit suites `tests/unit/transaction-review.test.ts`, `tests/unit/transaction-review-route.test.ts`, `tests/unit/transaction-review-ledger.test.ts`, and `tests/unit/transaction-review-render.test.ts`; updated `tests/unit/mobile-ledger-list.test.ts`, `tests/unit/table-toolbar-render.test.ts`, and `tests/unit/transaction-query-controls-render.test.ts`.
  - Added `tests/integration/transaction-review-concurrency.test.ts` (compare-and-set under real row contention, material-change reopen, cross-user rejection, cascade) and `tests/e2e/transaction-review.spec.ts` (review/persist/reopen, bulk, stale-selection clear, 390px), both self-skipping without an approved `TEST_SUPABASE_URL`.
  - `scripts/check-transaction-review.sql` now also asserts anon and MFA-insufficient denial; `tests/e2e/transactions.spec.ts` gating tightened to require the isolated-target opt-in.
  - Local gate green: `tsc --noEmit`, `npm run lint`, `npm run validate:palette`, `npm run build`, `npm audit --audit-level=high`, and the unit coverage gate (95% branches).

### Review-remediation notes (against the plan)

- The two source triggers were missing their `REVOKE` and would have failed `scripts/check-rls.sql` in `migration-check` CI; fixed.
- Bulk selection now resets on view/sort/filter/page navigation via a `key` on `TransactionReviewProvider` (plan §4.3 / AC-12).
- `validateReviewBatchPayload` now rejects unexpected top-level and per-item fields (plan §7.1).
- Feature stays flag-off (`transactionReview: false`) until the migration is applied to the live project and browser acceptance runs per plan §12.

## 2026-09-07: transaction review implementation plan

The user chose transaction review from the feature-gap shortlist and requested a detailed plan.
The [transaction review plan](../superpowers/archive/plans/2026-09-07-transaction-review-implementation-plan.md) is based on merged PR #165 at `74efddd` and current source inspection.
It keeps review separate from reconciliation and specialized candidate decisions, with independent persistent state, source-change reopening, whole-result filtering, and atomic selected-row writes.
Only planning documents changed; no application code or migration was created or applied for this feature.
The user subsequently confirmed all existing transactions should enter review, so the plan now uses two states and an all-history backfill.
Current planning status is tracked in [TODO.md](TODO-checkpoints-2026.md#transaction-review-plan-2026-09-07).

## 2026-09-07: relinked investment account duplication fixed locally

The authenticated production dashboard showed two distinct IDs for each of the IBM 401(k) and PayPal 401(k) accounts after the same Plaid Item was connected twice.
The displayed $89,663.04 investment total included both the stale and current account sets.
Branch `fix/relinked-account-dedup` now recognizes a duplicate only when two Items owned by the same user expose the same complete, unambiguous account set and one set is uniquely fresher.
Ambiguous single-account matches, missing masks, partial sets, tied timestamps, and matching household-member accounts remain visible.
The shared rule covers Dashboard, Investments, Accounts, net-worth snapshots, forecasting, debt planning, goals, advice, and account exports.
The production-shaped regression keeps the two current rows and computes $45,240.00.
No stored account, transaction, holding, or user preference is deleted or rewritten.
The [TDD evidence](../testing/relinked-account-dedup.tdd.md) records the RED and GREEN checks and the coverage result.
Final validation passed 469 unit files and 5,170 tests, 95.06% branch coverage, typecheck, lint, the production build, and the graph refresh.
The branch is not pushed, merged, or deployed, so production still shows the duplicate until delivery is completed.

## 2026-09-07: linked migrations applied and history reconciled

The user authorized applying the pending migrations before merging the application fixes.
Two historical version IDs were corrected after exact stored-SQL comparison, and all eight missing migrations were applied through the linked CLI.
The ledger now matches all 84 local versions.
PR #165 contains the fixes.
Its clean-stack check exposed an absent account lookup grant, reproduced locally with default grants removed and fixed through an additional explicit column-grant migration.
The follow-up also separates calendar loading and reconciliation rendering responsibilities and addresses the reported lint findings.
Live RLS assertions and read-only authorization probes pass, and deployed RPC/trigger definitions match the locally tested database.
The schema rollout preserves the old form's limited legacy insert while denying any client-created verified basis or retry result.
A fresh local migration run verifies that compatibility path, cross-user rejection, rollback, stale saves, MFA, revocation, and atomic note/goal writes.
The CLI's optional local catalog-cache refresh warned that Docker was unavailable after the successful push; remote SQL and ledger checks independently confirmed deployment.
Current rollout status is maintained in [TODO.md](TODO-checkpoints-2026.md#deployment-prerequisite).
The app merge and deployment remain for the user.

## 2026-09-07: repository review fixes implemented locally

The [repository review and implementation record](../reviews/2026-09-07-repository-opportunities.md) records fixes for all ten findings at `ef831c3`.
Reconciliation now uses verified opening balances, cleared activity, atomic writes, stale-preview checks, idempotent retries, and correct liability signs.
Manual-entry metadata is atomic; calendars share recurring occurrences; signed exports and manual-only daily maintenance are corrected.
Local verification: 468 unit files / 5,165 tests, 95.07% branch coverage, lint, typecheck, production build, palette validation, zero audit vulnerabilities, fresh-database migration and RLS checks, fault-injected financial writes, and local browser saves at desktop and phone widths.
The browser used an isolated database and a test-only auth response, not production writes or hosted Auth verification.
The subsequent migration rollout above completes the database prerequisites for these routes.
Supabase JS and Lucide received minor updates; the three proposed features were not implemented.
This implementation entry predates the migration rollout and pull-request handoff recorded above.

## 2026-09-07: PR #157 merged to `main`

PR #157 (UI audit + financial-workflow review findings) is merged to `main` as `7caaa2c`.
The branch-scoped entries below (`ui/page-audit` / `codex/ui-page-audit`, review head `61ec03c`) are now historical provenance, not open work.
Still open after the merge: a production deployment of `main`, the signed-in preview pass at desktop and phone sizes, and the migration-ledger reconciliation tracked in [TODO.md](TODO-checkpoints-2026.md#deployment-prerequisite).

## 2026-09-07: PR #157 follow-up fixes

The [follow-up report](../reviews/2026-09-07-pr157-follow-up.md) records the review findings, red/green reproductions, and ongoing verification.
The MFA helper rejects unavailable factor metadata and accepts a valid second authenticator for callers without explicit factor selection.
Dashboard and Recurring now share persisted recurring inputs and occurrence expansion; corrected amounts, manual items, and linked payments no longer use separate Dashboard heuristics.
The weekly-report complexity finding was addressed by extracting its cash-movement calculation.
Deployment history and prerequisites are owned by [TODO.md](TODO-checkpoints-2026.md#deployment-prerequisite).
Preview OAuth sign-in still returns to production; inspecting the provider redirect settings requires the user's Supabase dashboard login.

## 2026-09-07: implementation plan phases 0–5 (branch `ui/page-audit`)

Phases 0–4 are implemented and committed on `ui/page-audit` (all for PR #157): Phase 0 (PR-1/12/13 + ride-alongs), Phase 1 (S-1 migration `20260906140000`, S-2 ownership scoping, S-5/S-7 slices), Phase 2A (write-path hardening + refund-link RPC `20260906150000`), Phase 2B (canonical budget matching, clamped month arithmetic, recurring expansion, paged reads, cron 207s), Phase 3 (weekly transfer exclusions, price-spike predicates, payoff math incl. unplanned non-card debts, expense credits, route error checks), Phase 4 (privacy-blur scanner test, viewer-day threading via `resolveViewerToday`, calendar/advice/goal/profile TZ handling). A parallel session landed the complementary frontend pass (`87651df`) and CI/test/docs pass (`7406cb4`: `typecheck` + `validate:palette` + coverage in CI, vitest env placeholders + `TZ: UTC` + `restoreMocks`, auth-callback and assertion-hygiene tests).
Full gate green: lint, typecheck, palette, 461 unit files / 5,083 tests.
Two Phase 2B/3 follow-ups fixed after the fact: demo-route limiter mocks and the calendar IP-keyed limiter test helper.

Still manual (not done, never assumed):
- T-1: no status check is required to merge to `main` (ruleset `18543151`); require `CI / lint-build-test` and `Migration smoke-check` in GitHub settings.
- T-2: `supabase migration list --linked` re-verified 2026-09-07 (ledger in `TODO.md` is current, now including `20260906140000`/`20260906150000` as local-only); the eight local-only migrations remain unapplied, so the backup cron still fails on the linked project.
- Signed-in preview pass (desktop + phone) is still open.
- Plaid 47 / Nodemailer 10 / Vitest 5 majors deferred, each to its own PR.
- Provider-id upsert conflict targets (`accounts`, `transactions`) still key on the globally-unique provider id; per-user targets need a migration with backfill review, so code now scopes the surrounding reads/writes instead.

## 2026-09-06: PR #157 review remediation

Branch `ui/page-audit` (remote `codex/ui-page-audit`, unrenamed because it backs open PR #157).
All five findings in the [PR #157 review](2026-09-06-pr157-review.md) are fixed at review head `61ec03c`, with regression coverage for each.

Net worth (R1) now composes the same balance sheet everywhere.
The new `lib/net-worth-inputs.ts` owns the rule, and `lib/dashboard.ts`, `lib/net-worth.ts`, and `lib/forecasting-data.ts` all read it instead of keeping three near-copies.
The Dashboard loads `manual_accounts` and the caller's `dashboard_prefs` alongside `accounts`; a failed read of either throws rather than overwriting the stored snapshot with a smaller total, and a manual-only user now gets a live open-month point.

Dismissed recurring streams (R3) no longer produce Dashboard reminders.
`lib/dashboard.ts` applies the Recurring page's own eligibility rule, `dismissed_at` null and not `TOMBSTONED`, before deriving subscriptions, income streams, statuses, the bill calendar, and the cash-flow forecast.
The same defect was live in the calendar feed, which was publishing dismissed streams into the user's calendar app; `app/api/calendar/[token]/route.ts` now filters them out too.

The mobile holdings card (R2) carries labeled price, quantity, weight, and change, and the account name wraps rather than truncating so the mask survives.
The last two duplicated account labels (R4) in `DashboardToolbar` and `WealthView` now use `accountDisplayLabel`; matching still keys on `account.id`.
The admin sync-job panel (R5) selects `job_type` rather than the nonexistent `source`, separates query failure from a genuine empty state, formats timestamps through `formatTimestampUtc`, and maps `failed` to the danger tone.
`last_error` was deliberately left out of that panel: the page is framed as a redacted operational view and that column carries arbitrary provider text.

The six Sonar annotations from the reviewed head are cleared: direct re-exports in the three `lib/import-*.ts` files and `toHaveLength` in `tests/unit/coverage-boost-95-plus.test.ts`.

Validation: 453 unit files and 5,036 tests pass, up from 449 and 5,015, with lint, typecheck, and the production build clean, and the graph updated.
No migration was written or applied, and no production financial record, bank connection, or consent flag was touched.
The signed-in preview pass at desktop and phone sizes is still open and needs the user to sign in to the preview themselves.

## 2026-09-05: UI page audit and local fixes

Branch `codex/ui-page-audit` contains fixes for 17 confirmed UI findings, with a [coverage matrix and reproductions](../reviews/2026-09-05-ui-page-audit.md) and [detailed implementation plan](../superpowers/archive/plans/2026-09-05-ui-page-fixes.md).
The changes cover shared dark-theme controls, settings layouts, mobile recurring rows, account labels, current net-worth history, funded goal review, investment freshness, and explicit AI consent.
The full coverage run passed 4,947 unit and script tests, including 95.05% branch coverage; lint, typecheck, build, palette validation, and graph update passed.
The browser URL security policy rejected further production-tab inspection during continuation.
Post-fix browser checks, login/signup/admin pages, additional states, and the exact recurring-widget mismatch remain unverified.
No production financial records, bank settings, or consent were changed, and no deployment was made.

## 2026-09-05: Savings-rate period alignment

The dashboard now uses the most recent complete month for the savings-rate card when the active month is the current calendar month.
Cash-flow and spending tiles remain month-to-date for the active month.
The savings-rate card names the month used for its income and spending basis, and shows an unavailable state when no complete month is in the six-month window.
Focused tests, the full unit suite, coverage, lint, typecheck, build, palette validation, graph update, and fresh remote checks pass.

## 2026-09-05: Bulk transfer review action

Branch `codex/bulk-transfer-linking` adds explicit row selection, a select-all checkbox, and a `Link all transfers` action to the transfer review panel.
The action sends one bounded bulk request with up to eight concurrent per-pair operations, reuses the existing ownership and transfer invariant checks, and reports partial failures while leaving failed rows available for retry.
Individual link actions are disabled while a bulk operation is running to prevent overlapping writes.
Bulk requests use their own five-per-hour limiter so a user who exhausted the single-link limiter can still process the review list in one intentional action.

Validation passed with 4,909 unit tests, 95.04% branch coverage, lint, typecheck, and the production build.
The full coverage command was not allowed to run its live integration files because `TEST_SUPABASE_URL` is not approved on this machine.
This branch has not been deployed or exercised against production financial data.

## 2026-09-05: Savings-rate denominator context

The dashboard keeps the signed savings-rate calculation, but now flags a period where spending is more than ten times recorded income as denominator-sensitive.
The card exposes the recorded income and spending amounts in its explanatory copy so a large negative percentage is not mistaken for a calculation failure.
The active calendar month now uses the most recent complete month for this card, while cash-flow and spending tiles remain month-to-date.
The six-month savings-rate series now uses the same shared signed calculation and returns no rate for months without an income denominator.
The focused and full unit suites, coverage, lint, typecheck, build, palette validation, graph update, and fresh remote checks all pass.
The full coverage command still does not run live integration files because `TEST_SUPABASE_URL` is not approved on this machine.

## 2026-09-05: Third review of PR #153

Reviewed head `6c69927` and reproduced two residual defects through request-handler regressions with isolated dependencies.
Rule preview took about 1.7 seconds for one repetitive 300-character bank description under `.*a.*a.*!`.
Accepted merchant patterns now execute through browser-compatible RE2JS while retaining existing shape validation.
Backup delivery previously deleted its claim after sending when the completion write failed.
The new `20260905120000_backup_send_boundary.sql` migration records sending before SMTP and prevents automatic retries of uncertain delivery outcomes.
Pre-send failures remain retryable; uncertain outcomes fail visibly until reconciled with the mail provider.
The linked migration ledger is recorded in `TODO.md`; no production migration was applied.
Validation: 4,902 unit tests passed, the 46 restore tests passed again after the Sonar refactor, and lint, typecheck, production build, palette validation, and dependency audit passed.
All six signed-out browser smoke tests passed against the local production build.
The formerly slow pattern completed in 3.6 ms in Chromium with the browser-compatible matcher.
Authenticated production writes and recovery tests were not run.

## 2026-09-05: Second review round on PR #153

Branch: `codex/comprehensive-review-remediation` (unchanged).

The 2026-09-04 entry below claims all 33 findings were "fully resolved".
A second review of the branch at `4ddf547` rejected that, reproducing defects against seven findings plus four unfinished follow-ups.
Read the 2026-09-04 entry as the record of what each package touched, not as a statement of what shipped.
[`TODO.md`](TODO-checkpoints-2026.md) now carries the accurate closed / closed-with-a-limit / deferred split.

What this round changed:

1. **FF-02, MFA and revocation gates were incomplete.**
   `life_events`, `credit_card_bills` and `account_reconciliations` still had owner-only policies, and a wider audit found 37 user-data tables in the same state.
   `supabase/migrations/20260905100000_mfa_gate_remaining_user_tables.sql` rewrites each policy in place from `pg_policies`, ANDing the two gates onto the recorded predicate so no existing ownership check is retyped by hand.
   `profiles`, `user_session_records` and `mfa_backup_codes` are excluded on purpose: all three are read before a session can reach AAL2.
2. **FF-06, the regex guard only looked at groups.**
   `^a*a*a*a*a*a*!$` has none, so it compiled and then ran for seconds.
   New `lib/regex-safety.ts` defines a restricted language: no ambiguous quantified group, no two adjacent loops over a shared character, at most three loops.
   RE2 and worker-thread timeouts were not options, because `safeCompileRegex` is imported by a client component.
3. **FF-09, backups could not restore what they promised.**
   Added the missing annotation columns, the account provider keys, and receipt image bytes.
   `accounts` and `manual_accounts` now upsert instead of delete-then-insert, so a restore no longer cascades the ledger away before refilling it.
   Both remaining limits (an 8 MiB image budget, and accounts whose Plaid item is gone) are reported in the archive and the restore result rather than hidden.
4. **FF-10, backup deduplication was not durable.**
   New `public.backup_deliveries` journal; the claim is the insert, so the primary key arbitrates concurrent runs, and both the claim and the completion check their errors.
5. **The rest.**
   FF-13 signed expense credits; FF-12 loan-payment double counting and net-worth-parity starting balances; FF-30 fail-closed test-database guard; FF-07 export copy; FF-26 one import workflow; FF-27 session and audit timestamps.
6. **Three Sonar findings.**
   `computeForecastMilestones` cognitive complexity, `table()`'s eight parameters, and a rethrow-only catch in the transfers route.

Verification: 444 test files, 4,900 unit tests, all passing.
Branch coverage is 95.07% against the 95% gate; lint, typecheck, `next build` (70 routes) and the palette validator are clean.

`.github/workflows/migration-check.yml` applies every migration to a clean Postgres and then runs `scripts/check-rls.sql`, so both new migrations are executed in CI, not merely reviewed.
That run is also what caught `backup_deliveries` having RLS enabled with no policy; it is now in the script's documented deny-all exception list, beside `rate_limit_counters`.
`check-rls.sql` gained an FF-02 assertion in the same pass: every `authenticated` policy on a `public` table must carry both the revocation and MFA gates, excepting only `profiles`, `user_session_records` and `mfa_backup_codes`.
Checking it against the applied schema rather than trusting the migration is deliberate, because the next migration that copies an owner-only policy from an older table would otherwise reopen the hole silently.

**Not verified, and not claimed.**
Neither migration has been applied to the *linked* project.
Apply both by hand before deploying: the backup cron writes to `backup_deliveries` on every run, so shipping the code without `20260905110000` fails every backup.
Production exploit testing and a live restore from a real archive were also not performed.

## 2026-09-04: Comprehensive review remediation (Packages A–J, FF-01 through FF-33)

Branch: `codex/comprehensive-review-remediation`.
> **Superseded.** This section claimed all 33 findings were fully resolved. The 2026-09-05 review found seven of them
> reproducible and four follow-ups unfinished; see the entry above. Kept for the record of what each package touched.

All 33 findings identified in `docs/reviews/2026-09-04-comprehensive-review.md` and planned in `docs/reviews/2026-09-04-implementation-plan.md` were addressed in this round.

Key architectural and behavioral updates:
1. **Security & Session Enforcement**:
   - `supabase/migrations/20260904120000_session_revocation_and_mfa_hardening.sql`: RLS policy allowing users to select their own `user_session_records`.
   - `app/api/settings/sessions/route.ts`: Switched GET to cookie-bound user client; restricted service-role client strictly to session revocation.
   - `lib/http.ts`: MFA verification fails closed (503) on `aalError` instead of falling back to aal1.
   - `lib/rate-limit.ts`: Added `failClosed` option for sensitive / security routes.
2. **AI Consent & Rules Engine**:
   - `lib/ai-gate.ts`: Introduced `resolveAiConsent` strictly enforcing double-consent (`ai_settings.enabled` AND `profiles.ai_export_enabled !== false`) and failing closed (403/503) on errors or missing profiles.
   - `lib/rules-engine.ts`: Regex compilation validates length (<= 250 chars) and complexity to prevent ReDoS before evaluating rules.
   - `lib/ai-provider.ts`: Server-only AI provider routing (`claude-sonnet-4-6`) explicitly filters out transfers and loan payments from prompts.
3. **Data Lifecycle & Account Hygiene**:
   - `app/api/account/route.ts`: Purges user-owned storage objects (`avatars` and `receipts`) via service role client before deleting auth user to prevent Supabase deletion failures and orphaned bytes.
   - `lib/user-data.ts`: Deterministic 1,000-row chunked pagination for takeout and backup; added full state table coverage (`account_preferences`, `credit_card_bills`, `life_events`).
   - `app/api/cron/backup/route.ts`: Fails with non-200 status when user queries error; skips redundant monthly backups.
4. **Financial Calculations & Forecasting**:
   - `lib/net-worth.ts`: Properly respects `include_in_net_worth === false` across accounts and throws on query errors rather than reporting partial net worth.
   - `lib/forecasting.ts`: Ensures cash conservation in `stepMonth` (balance adjusts for income minus expenses); computes un-clamped negative savings rates for honest debt visibility.
   - `app/forecasting/page.tsx`: Uses median monthly expense for milestone calculation.
5. **Transaction Integrity & Ledger Depth**:
   - `lib/transaction-quality.ts`: Symmetric transfer detection date window (+/- days).
   - `app/api/transactions/transfers/route.ts`: Pre-filters already linked transfer transactions and enforces account distinctness.
   - `lib/ledger-query.ts` & `app/wrapped/page.tsx`: Adds explicit year filter bounds to prevent unbounded history scans.
6. **UI/UX Polish**:
   - Investments widget displays itemization notices when balance is present without holdings.
   - Recurring widget clearly labels income vs expense, marks overdue items, and clarifies dropdown range ("Next 7 days").
   - Budget page provides horizon-aware shifting, visible period labels, and guided unconfigured state.
   - Goal cards distinguish missing pace evidence with `"no-pace"` badge and bookkeeping disclaimers.
   - Settings sessions displays human-readable device/browser labels (`lib/security-account.ts`) and readable audit actions (`AuditLogSection.tsx`).
7. **Verification & Freshness**:
   - Production database safety check enforced in `tests/setup.ts`.
   - CI audit made blocking (`npm audit --audit-level=high`).
   - Minor dependencies updated cleanly via `npm-check-updates`.
   - All 438 test files (4,775 tests) pass 100%. TypeScript (`tsc --noEmit`), ESLint (`npm run lint`), palette validator, and `next build` all exit 0.

## 2026-09-04: documentation refresh and deployment-state reconciliation

PR #151 is merged into `main`.
Completed reviews, plans, and prompts were moved under `docs/archive/` and
`docs/superpowers/archive/`; those files are provenance, not current
instructions.

The linked Supabase migration ledger does not match the local names for
`20260902220000_smart_rules_regex`, `20260903010000_merchant_rules_tags`, or
`20260904000000_account_preferences_atomic`.
It contains two different September 3 remote entries that are not present
locally.
Reconcile that history before describing those migrations as deployed.

## 2026-09-03: PR #149 review round and migration state

PR #149 (`feat/frontend-motion-and-power-features`) went through a full review;
the findings and their reasoning are archived in
`docs/archive/CODE_REVIEW-PR149-2026-09-02.md`.

The scheduled-transactions, budget-template, linked-transfer, and account-
reconciliation migrations are recorded as applied to the linked project
`zrxbmmtqqhlwtrinocww`.
The smart-rules, merchant-tags, and account-preferences migrations need their
remote-history mapping reconciled before they can be called deployed.

The first four were already applied and were verified rather than assumed: the
`linked_transfers` one matters most because its second half widens
`transaction_review_decisions_kind_check` to `('duplicate', 'refund',
'transfer')`.
The smart-rules and merchant-tags schema changes were recorded as applied in
the earlier review, but their current remote migration names do not match the
local files and must be reconciled before relying on that record.

Backup restore ships **disabled**.
`executeRestore` deleted `accounts` before reinserting them, and `accounts` cascades into `transactions` and most of the schema, while the reinsert could never satisfy the `plaid_item_id` / `plaid_account_id` NOT NULL columns because `plaid_items` holds the encrypted Plaid token and is deliberately outside the backup registry.
That is a design gap rather than a missing column, so the surface sits behind `FEATURE_FLAG_DEFAULTS.backupRestore: false`, gated in the route immediately after `requireUser()`.
The redesign is recorded in `docs/TODO.md`.

## 2026-08-30: PR #130 hybrid recurring detection

Branch `codex/pr-130-recurring-impl` adds a local recurring detector that fills the gap when Plaid returns no recurring stream, on top of the Plaid 46 upgrade the PR already carried.

Plaid stays authoritative.
A deterministic detector reads canonical transactions and materializes inferred streams into the existing `recurring_streams` table, so the calendar, review, dismissal, override, notification, and household behavior all keep working unchanged.
Thresholds are weekly 8-in-8-weeks, biweekly 4-in-8-weeks, monthly 3-in-4-months, and quarterly 3-in-10-months; annual is never inferred because three annual occurrences exceed reliably available history.
Amounts qualify as fixed, single newest price step, or bounded variable, and a variable stream additionally needs a utility or bill category or a recurring signifier and is rejected outright for an `in store` channel.

Inference runs after transactions are durably synced: manual refresh and the daily cron take the full hybrid path, auto refresh runs local inference only so Plaid request volume is unchanged, and both the transaction and the new `RECURRING_TRANSACTIONS_UPDATE` webhooks reconcile the affected item.
An import commit into a connected account also triggers it.
Failures degrade rather than break: a detector error never fails an already durable sync, webhook, or import.

**All three migrations are applied to the linked project** (`20260830190000`, `20260830200000`, `20260830210000`).
Two of them did not compile against a real Postgres and were fixed while applying: an unparenthesized `CASE ... THEN` inside an `IF` condition truncated the expression, and `datetime_field_value_out_of_range` is not a real condition name.
Both had passed review because pgTAP could not run locally without Docker.

Local verification passed typecheck, lint, production build, `npm audit` with zero vulnerabilities, and 4,338 tests across 406 files including the live-Supabase integration suite.
The three existing recurring browser tests pass.

The new `infers a monthly stream when Plaid omits it` browser test is **written but never executed**: it needs Plaid sandbox credentials, and `.env.local` points `PLAID_ENV` at production.
It self-skips rather than issuing sandbox calls with a production secret.
Run it in an environment with `PLAID_ENV=sandbox` and matching `PLAID_SECRET` before treating the browser regression as proven.


## 2026-08-29: PR #137 exact-head review and remediation

Branch `codex/monarch-production-alignment` implements Phase 0 through Phase 6 of the Monarch alignment plan.
The second full review confirmed and fixed merchant-rule precedence, recurring-calendar keyboard and ARIA behavior, cursor-health persistence, budget replacement identity, import conflict approval, override validation, canonical export dependencies, bounded reads, weekly and annual override propagation, liabilities preservation, bounded sync progress, repair locking, reconciliation aggregation, investment-account coverage, and user-timezone date boundaries.

The recurring calendar now uses full date keys, a single roving tab stop, real grid rows, and the actual last date of the month.
Normal transaction sync and repair both apply and persist bounded page progress, reject unknown accounts before cursor advancement, and coordinate through the item claim lock.
Account reconciliation now uses `20260829173000_account_reconciliation_aggregate.sql` to compute owner-scoped integer-cent totals and per-account coverage in PostgreSQL instead of downloading up to 20,000 rows per account.

Plaid Liabilities bill synchronization is disabled by default through the `liabilitiesSync` feature flag because it adds a separately billed provider request for each user and sync run.
Enable it only after Plaid product access and quota impact are approved by adding `liabilitiesSync` to `FUNDFLOW_FEATURE_FLAGS`.
The older APR enrichment path remains separately gated by `PLAID_LIABILITIES_ENABLED=1`.

The original migrations through `20260829160000` are present in the linked migration ledger.
The four follow-up migrations are recorded as applied in the linked migration
ledger.
They should still be rechecked with the linked ownership, retirement,
identity, and reconciliation assertions before any production claim is made:

1. `20260829170000_credit_card_bill_insert_ownership.sql`
2. `20260829171000_life_event_retirement_amount.sql`
3. `20260829172000_goal_import_identity_unique.sql`
4. `20260829173000_account_reconciliation_aggregate.sql`

The migration ledger is evidence of deployment, but it does not replace the
linked behavioral checks or the authenticated production comparison.

Local verification passed lint, typecheck, production build, 4,147 unit tests, the focused sync integration suite, and the recurring and repair browser acceptance paths.
Unit coverage is 98.09% statements, 95.11% branches, 98.76% functions, and 99.08% lines.
`npm audit --omit=dev` reports zero vulnerabilities.
The linked migration ledger confirms those four migrations are present remotely.
The exact Production deployment commit and authenticated comparison remain
external verification steps.

The tracked-tree privacy pass removes 29 personal screenshots and attachments, deletes the live-data remediation plan, and replaces exact live financial evidence with synthetic values and generic labels.
The ignored local `qa-shots` folder was also moved out of the repository workspace because its generated reports and live-data screenshots contained personal identifiers.
The retained visual-regression baselines are generated from the disposable `Quality Reviewer` fixture and contain only synthetic data.
The tracked tree contains no occurrence of the requested personal email address or username.
Deleting `.vscode/settings.json` intentionally removes the repository-specific SonarLint connected-mode identifier; developers may configure connected mode locally without committing that file.
Historical Git objects and author metadata are outside a normal PR deletion and require a separately authorized coordinated history rewrite if permanent historical erasure is required.

## 2026-08-28: PR #134 UI review remediation (F1-F12)

PR #134 is merged.
The point-in-time review and remediation notes are archived under
`docs/archive/`.

### Follow-up review fixes (historical working-tree state)

A second review of the uncommitted remediation caught a regression and a correctness bug in the F2 (Review PDF) work, plus a few smaller items.

**`/api/export/report` now serves both cadences.** F2 made `month=YYYY-MM` mandatory, which 400'd the two existing no-parameter callers (`app/reports/page.tsx` and `components/settings/ExportSection.tsx`), replacing the app with raw JSON.
The route now takes `month` as optional: given, it is a monthly review; omitted, it is the current week (from `profiles.timezone`), matching the Monday cron.
`WeeklyReportPeriod` carries a `kind` (`"weekly" | "monthly"`, absent means weekly), and `buildWeeklyReportModel` measures budgets against the full `monthlyLimit` for a monthly period instead of the `* 12 / 52` weekly proration (which had marked every monthly budget ~4x over).
`generateWeeklyReportPdf` resolves its "week"/"month" copy from `period.kind` via the exported `reportCadenceCopy` helper; the model field `weeklyAllowance` was renamed to `allowance`.

**All three PDF download buttons now use `components/review/ExportReportButton`** (fetch + blob), so a 403/400/500 shows an in-app error instead of navigating the browser to a JSON error document.

Smaller: `loadCanonicalProjection` no longer `await`s the split-chunk batch inside its `Promise.all` (it was serializing the five dependency queries behind every split read); the receipt-scan file picker shows the chosen filename again; two `app/globals.css` indentation slips fixed.

The twelve review findings are addressed. The two high-severity correctness fixes changed shared loaders, so they are worth carrying forward as rules:

**Supabase ranges are inclusive and PostgREST caps a single response at 1,000 rows, so every ranged read must carry an explicit date+id order and page deliberately.** The Year in Money page and the duplicate-review loader both silently read only 1,000 rows at volume; both now page through the canonical loader or an equivalent ordered range walk.

**A 500-id `in()` list overflows Node's 16 KB header limit (`UND_ERR_HEADERS_OVERFLOW`).** The split-chunk size is now 250 in `lib/finance-query.ts`, `lib/cash-flow-data.ts`, and `lib/weekly-report-data.ts`, and split reads run with bounded concurrency (`runBatched`, cap 6) instead of firing every chunk at once.

`fetchFinanceTransactions` now issues one exact count in parallel with page zero and fetches the remaining pages in bounded concurrent batches, which took Cash Flow from ~9–10 s to under 4 s warm at all three viewports.

The F10 contrast fixes changed the light accent to a burnt orange (`--accent: #9a3412`), added `--accent-foreground` (white) and `--accent-strong-foreground` (dark) so both the dark and vivid orange fills pass AA, darkened muted/success/danger, and lightened the dark muted. `scripts/validate_palette.js` now gates these exact text pairs at 4.5:1. Re-step with the validator, never by eye.

The axe verification required real signed-in scanning: unauthenticated probes against protected routes redirect to the login page and report login-only contrast nodes, and a theme flip needs a settle delay before axe samples colors.

## 2026-08-21: documentation refresh and archive

Branch `docs/refresh-and-archive-2026-08-21`. Docs only, no runtime code touched.

**The "no in-app AI" rule was false and had been for a while.** `CLAUDE.md`
stated it as a hard product constraint while `app/api/ai/{insights,ask,receipt}`
had been calling the Anthropic SDK; `README.md` still said "instead of sending
your data to an LLM" and listed AI insights as *planned*. All three now
describe what the code does: export stays the default path, and the in-app
surface is documented as opt-in twice (deployment key plus per-account
consent), aggregate-only, per-user rate capped, and degrading to the local
rule-based summaries rather than erroring. The privacy contract, not the
absence of AI, is the thing to protect. `docs/ARCHITECTURE.md` gained an
"In-app AI" section with the invariants, and `.env.example` finally documents
`ANTHROPIC_API_KEY` (it never did, so the feature was undiscoverable).

**Two findings came out of writing that up**, both recorded at the top of
`docs/TODO.md` and deliberately left unfixed in that documentation refresh:
the default model id was not a real model (and `insights` masked the failure by
falling back to local summaries), and `/api/ai/receipt` was gated on
`ai_settings.enabled` only, despite a docstring claiming the same double
consent as insights. Both findings were resolved in the September AI hardening
work; this entry preserves the state of the earlier refresh.

**Archived, not deleted.** Closed reviews and superseded changelogs moved to
`docs/archive/` (with a new `docs/archive/README.md` index saying what each
was and what replaced it); the eleven July plans and six July specs, whose
phases are all marked Done in `docs/TODO.md`, moved to
`docs/superpowers/archive/`. `docs/` is now six live files. Every inbound
link was repaired, which is worth knowing before writing a new one: these
docs cite each other constantly by backticked repo-root path, so a move is
never just a move.

## 2026-08-21: migration import from Mint, Monarch, and YNAB

Branch `feat/production-readiness-2026-08`. Plan:
`docs/superpowers/archive/plans/2026-08-21-migration-import.md`.

**What shipped.** Three pure sniffer+normalizer pairs feed the existing
import pipeline: `lib/import-mint.ts`, `lib/import-monarch.ts`,
`lib/import-ynab.ts`, each emitting the existing `ImportedRow` shape with
Plaid sign convention (positive = money out).
Mint's sign comes from `Transaction Type` (`debit`/`credit`), never from the
raw `Amount` magnitude. Monarch's signed `Amount` is negated at the
normalizer boundary. YNAB reuses the shared `twoColumnToSignedAmount` rule
extracted from the generic debit/credit branch in `lib/import.ts`, preferring
`Category Group/Category` over the bare `Category` column.

`lib/import.ts::detectSourceFormat` now dispatches OFX → Mint → Monarch →
YNAB → plain CSV in one place, and both `/api/import/preview` and
`/api/import/csv` dispatch through it, replacing each route's duplicated
inline OFX-vs-CSV branch.

**Category gap closed.** `import_review_rows` gained a nullable `category`
column (migration `20260821155029_import_review_row_category.sql`, applied to
the linked live project on 2026-08-21) so a staged row's category survives
preview and the commit route threads it into `pfc_primary` instead of
hardcoding `null`. Mint/Monarch/YNAB rows carry real categories; this was the
one correctness gap the plan's research surfaced.

**Verification.** `npm run lint`, `npm run test:unit` (2552 tests), and
`npm run build` are all green. New unit coverage: `import-mint.test.ts`,
`import-monarch.test.ts`, `import-ynab.test.ts`, plus `detectSourceFormat`
cases and route-level tests for no-manual-mapping preview, the
deterministic-id upsert path, and commit-time category threading.

**Not verified end to end.** The three acceptance criteria from `features.md`
§6 (preview+commit each format through the review queue without manual
mapping; re-import idempotency; second-import remembering nothing new) are
covered at the unit level but were not exercised against the live dev server
with real files. The plan's literal "re-import reports imported: 0" does not
match the csv route's response semantics (`imported` counts rows in the
file, not rows newly inserted); idempotency is guaranteed by the
deterministic `import-<hash>` ids, which the unit tests prove collide on
re-import.

## 2026-08-20: production-readiness pass (branch `feat/production-readiness-2026-08`)

Phase 0 (mechanical), Phase 1 (fresh security/money review), Phase 2
(dependabot sweep), and Phase 3 (owner-decision checklist). See
`docs/archive/Security-Review-2026-08-20.md` for the full Phase 1 findings.

**nanoid CVE (GHSA-2v37-7h3g-55p8, alert #18).** `npm audit fix` bumped nanoid
3.3.17 → 3.3.18 via the single deduped `postcss@8.5.25`, which is the common
path behind all three introduction routes (`@tailwindcss/postcss`, `next`,
`vitest`). `npm audit` is now clean and the full unit suite passes. No
`overrides` entry was needed.

**VAPID keys.** The key pair generated during the original pass was exposed in
the PR description, removed on 2026-08-20, and must be treated as burned.
Generate a new pair directly in the deployment environment before enabling push notifications.
Placeholder entries (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`,
`NEXT_PUBLIC_VAPID_PUBLIC_KEY`, optional `VAPID_SUBJECT`) remain in `.env.example`.

**`rls_auto_enable()` grants.** New migration
`20260820000000_revoke_rls_auto_enable_grants.sql` revokes `PUBLIC`/`anon`/
`authenticated` execute on the platform-managed function, guarded on its
existence (safe no-op in self-hosted / fresh dev where the function does not
exist). Replacement grant is `service_role` only, matching the
`20260810170000` trigger-function precedent. Applied to the linked live project
on 2026-08-20 and verified with direct privilege checks and `scripts/check-rls.sql`.

**Migration status on the linked live project (`zrxbmmtqqhlwtrinocww`).**
Verified via `supabase migration list`: `20260814100000` and `20260820000000`
were applied on 2026-08-20 after correcting the transaction category index to
use the real `pfc_primary` column. A post-apply dry run reports the linked
database is up to date, and direct catalog queries confirm all six intended
indexes exist.

**Phase 1 review.** Reviewed the 14-phase parity program + last two weeks of
commits (multi-currency conversion, forecasting milestones, multi-format
exports, advanced merchant rules, performance indexes) plus the three
`20260812*` migrations. No cross-user leak or money-correctness regression
found. All new SECURITY DEFINER RPCs are correctly hardened and scoped. The
key findings: (a) `lib/currency.ts` multi-currency engine is shipped but
unwired (dead code — not imported anywhere); (b) FIRE milestone wording
implying a guarantee was **fixed inline** with a regression test;
(c) `toLedgerCli`/`toTaxCsv` are unwired dead exports; (d) regex merchant rules
are self-only ReDoS surface; (e) export routes are unrate-limited (consistent
with existing exports). See the findings doc for (a), (c)-(e) and the
owner-decision items.

**Phase 2 sweep.** `gh pr list --state open` returns zero open PRs, and the
only open dependabot alert (#18, nanoid) is fixed by this branch's Phase 0.1
commit. Nothing to merge.

**Phase 3 checklist.** Added to `docs/TODO.md` ("Added 2026-08-20"): exact
steps for the custom domain, E2E CI secrets (`gh secret set` commands),
Plaid Liabilities, VAPID keys, and the migration deployment status.

## Previous delivery: PR #114, Sonar refactor plus its review fixes

PR #114 (`fix/form-control-accent-color`) is merged and refactored the reported
Sonar cognitive-complexity findings across 85 files.
Every check on it was green, Sonar's quality gate included, before the review below ran.
The last Sonar finding (S4323 on `app/api/goals/accounts/route.ts`) is fixed by extracting `NumericColumn`, `GoalBaselineRow`, and `AccountBaselineRow`.

A review of the diff against `main` found four behavior regressions the refactor introduced and the full suite did not catch.
Each one now has a test that was confirmed to fail without its fix.

**postgrest-js appends `order()` calls rather than replacing them.** Hoisting a shared query builder that baked in `.order("date")`/`.order("id")` made the ledger ignore `?sort=` entirely, because the requested sort landed behind the default. The builder is now split: `buildLedgerFilterQuery` is deliberately unordered, and `buildLedgerScanQuery` adds the fixed total order that `range()` chunking needs.

**`x` is a card-mask character and also a letter.** Unifying the two report mask strippers into `lib/account-label.ts` turned "Amex 1234" into "Ame". The helper now gives back letters borrowed from the end of a word, which also fixes `lib/report-pdf.ts`, broken this way before the refactor.

**A hand-written scanner replacing an email regex leaked PII.** `redactEmails` treated trailing punctuation as part of the domain, so `user@example.com!` failed the TLD check and passed through whole into the admin alert inbox and the logs. The span now ends at the last real `.tld`.

**A regex finding and a behavior contract can both be real.** Narrowing `/^-+/` to `/^-/` in `lib/ical.ts` silenced S8786 but changed VEVENT UIDs for names with two or more leading or trailing non-alphanumerics, and a subscriber reads a changed UID as a second event. The finding was legitimate: `/-+$/` is unanchored at its start, so a long dash run retries at every position. Restoring the quantifiers would have reopened it, so the trim is now done by index instead, which keeps the UIDs and clears the rule. Reach for a non-regex form when a pattern is both flagged and load-bearing, rather than picking one of the two to sacrifice.

One more worth carrying forward: reading a deprecated SDK field through a computed key (`legacySession[["on","success"].join("_")]`) silences the deprecation rule by hiding the field from the compiler, grep, and static analysis at once.
A locally declared type expresses the same intent and keeps the read checked.

## Previous delivery: security hardening (PR #110)

A full-repository security review (`docs/archive/CODE_REVIEW-2026-08-10.md`, `docs/archive/Security-Review-2026-08-10.md`) and the fixes for every finding it raised: H1-H5, M1-M15, L1-L12, plus the Next.js 16.3.0 upgrade for the `sharp`/libvips CVEs.

All nine `supabase/migrations/20260810*` files are applied to the linked live Supabase project `zrxbmmtqqhlwtrinocww`.
The final migration, `20260810180000_recurring_streams_drop_client_write.sql`, was applied on 2026-08-10 before merge.
A post-apply migration dry run reports that the remote database is up to date.
Live verification confirms the guarded `recurring_streams_select_visible` policy remains and the unintended `recurring_streams_update_own` client-write policy is gone.
The database prerequisite for merging PR #110 is complete.

The live-only `public.rls_auto_enable()` event-trigger function is not created by this repository and remains executable by `PUBLIC`, `anon`, and `authenticated`.
Both `scripts/check-rls.sql` and the Supabase security advisor flag those grants.
This is a separate follow-up, not a PR #110 migration prerequisite, and it should be corrected through a checked-in migration or Supabase-managed configuration rather than an undocumented live-only change.

Two behavior changes worth remembering.
`/api/plaid/exchange` now requires a `link_token` in the body and consumes it single-use, so any caller other than `ConnectBankButton` has to send one.
The webhook route no longer honours the `NODE_ENV === "test"` bypass, so tests that need to skip signature verification must pin `PLAID_ENV=sandbox` with a non-production `NODE_ENV`; `tests/integration/webhook.test.ts` does this explicitly now.

## Previous delivery: a reported "web login is broken" that was never the app

The report was that web login was broken while mobile worked.
It was neither an auth defect nor a deployment defect.
The login page was rendering with its stylesheet missing, which looks like a broken app but leaves sign-in working underneath, and the cause was a **browser ad blocker** blocking the CSS request.

The diagnostic trap is worth carrying forward, because it cost most of the session.
A clean-engine reproduction passed at every step: `curl` fetched the stylesheet with a 200, and Playwright WebKit rendered the production page perfectly and completed a real sign-in attempt against live Supabase, returning "Invalid login credentials" for bad input.
Neither loads browser extensions.
**A passing Playwright or `curl` reproduction rules out the server and says nothing about the user's browser.**
When a page is unstyled in a real browser but fine in automation, suspect an extension before anything server-side, and ask for the user's own Network tab, where a blocked request reads as blocked rather than as a 404.
NordVPN Threat Protection was also active and served a malware block page for the domain, which was a convincing red herring; disabling it changed nothing.

Two unrelated defects were found while investigating and are fixed.

`/manifest.webmanifest` was returning a 307 to `/login` for signed-out visitors, because the proxy matcher excluded `sw.js` but not the manifest.
The browser then parsed a login page as JSON and reported that the manifest was not valid JSON data.
Verified by curl before and after; it now returns 200 with `application/manifest+json`.

`public/sw.js` precached `/`, `/login`, and `/signup` into a cache named by a hardcoded constant.
The activate handler only deletes caches whose name differs, so cleanup was a permanent no-op and those documents outlived every deployment, still pointing at `/_next` chunks that later deploys delete.
Precaching is removed, navigations are network-only, and only `response.ok` is cached, since `cache.put` will otherwise happily store a 404 and pin the failure.
This was a latent bug, not the reported one.

Two SonarQube findings on `proxy.ts` are resolved.
`PUBLIC_PAGE_PATHS` is now a `Set`, which required widening the source-parsing regex in `tests/unit/proxy.test.ts`; that guard was re-verified to still fail when a path is added to the allowlist.
S7780 (`String.raw`) is suppressed rather than applied, with the reason in a comment: Next statically analyzes `config.matcher` at build time and ignores anything that is not a plain literal, so a tagged template would silently disable the matcher and with it the `sw.js` and static-asset exclusions.

Documentation was restructured in the same pass, around one rule.
**`CLAUDE.md` is how to work in this repository; documentation is what the repository contains.**
It was 336 lines and had become a repository manual, which competes for attention with the actual task every session.
It is now 117 lines and holds only rules.

Everything descriptive moved out verbatim, so nothing was lost.
`docs/ARCHITECTURE.md` is new and holds the request path, the full `lib/` module catalogue, the two-Supabase-clients detail, and the subsystem invariants in long form.
`docs/PALETTE.md` is new and holds the ΔE and contrast measurements behind the chart-palette rules.
`CLAUDE.md` keeps the short imperative version of each rule and points at both.

Keep that split when adding to either file.
A new module's description belongs in `docs/ARCHITECTURE.md`; only a rule that changes how someone works belongs in `CLAUDE.md`.

`CLAUDE.md` also gained the service-worker and proxy-matcher invariants it had never recorded, plus the reproduction rule from this session's failure: `curl` and Playwright load no browser extensions, so a green run there rules out the server and proves nothing about the reporter's browser.
`README.md` gained a Troubleshooting section covering the unstyled-page symptom, and `docs/QA.md` gained an ordered procedure for diagnosing "the app looks broken" reports.

## Previous delivery: every approved shipped-defect phase is implemented

Branch `fix/shipped-defects`, PR #99.
The reviewed plan is `~/.claude/plans/create-a-plan-on-toasty-treehouse.md`.

Phase A repairs the PWA identity, restores an environment kill switch for default-on feature flags, removes false security claims, makes the seven-slot dark chart palette pass the repository validator, and restores a clean lint boundary.
Phase B1 repairs the legacy browser baseline and the UI defects it exposed.
Phase C completes persistent private receipts, grouped dashboard budgets, investment day movement and movers, institution branding, bundled goal artwork, and OFX/QFX import preview.
Phase D adds debt payoff planning, recurring sinking funds, persisted cross-source duplicate review, Supabase passkeys, and multiple named TOTP factors as the recovery path.
The unusable custom backup-code table was removed because Supabase Auth does not expose backup-code consumption as an authentication factor.
Passkeys retain the existing server-side AAL2 invariant, so an account with verified TOTP still receives the TOTP step-up after passkey sign-in.

The five new migrations are applied to the linked live Supabase project.
Production Auth has passkeys enabled for `fund-flow-swart.vercel.app` with the canonical HTTPS origin.
The institution backfill updated all six live Plaid items, including four available logos and six brand colours.

Browser coverage now uses disposable live-Supabase users and deterministic finance fixtures.
It covers the completed feature journeys, the primary-route responsive matrix at 375, 430, 768, and 1440 pixels in both themes, collapsed and expanded shell states, the account menu, and 26 reviewed desktop visual baselines.

Two test-harness traps are worth knowing before writing more specs.
Playwright's default `caret: "hide"` on `page.screenshot()` mutates inline styles and races hydration on the next reload, so visual captures use `caret: "initial"`.
`getByLabel` substring-matches, so a bare `"History"` or `"Owner"` collides with sparkline labels and with the signed-in user's own email address.

### Post-review repair pass

A review of the finished branch found nine defects, all fixed on the same branch; `docs/QA.md` records each one.
The two worth carrying forward as rules rather than as fixed bugs:

Pairwise colour separation and surface contrast are independent properties, and passing one says nothing about the other.
The first dark re-step cleared every pairwise gate in `scripts/validate_palette.js` and still left three of seven slots under WCAG's 3:1 non-text minimum against the dark panel, because the validator only measured ΔE between series.
It now gates both, the dark set was re-stepped again to clear both at the light palette's own hues, and light `--viz-2`/`--viz-3` are carried as two named exceptions.
That exception list is a ratchet: never extend it to make a re-step pass.

A payoff plan keyed debts by display name, and account names are not unique.
Anything that joins a computed result back to its source rows must key on the id.

Phase C1 also shipped without the RLS integration test its plan required.
`tests/integration/receipts-rls.test.ts` now proves cross-user isolation over both the row and the Storage object, including that no client has a write path and that the object is reachable only through a server-minted signed URL.

One approved-plan deviation is worth knowing: Phase D4 called for one-time backup codes, and the branch removed the custom backup-code store instead.
The reasoning is recorded in the PR and in `docs/TODO.md` — Supabase Auth does not expose backup-code consumption as an authentication factor, so multiple named TOTP factors are the supported recovery path.
That was a deliberate substitution, not an oversight, but it is a scope change from the reviewed plan.

## Previous delivery: transaction sorting and staged filters

The Transactions page now has explicit Search, Date, Filters, and one shared Sort popover across desktop and mobile.
Date, account, category, subcategory, merchant, money direction, and account type changes are staged locally until Apply, while search applies on Enter or its Search button.
Applied chips, Clear filters, pagination, browser history, column state, and saved views all preserve the normalized ledger URL contract.
Date and displayed signed amount use deterministic database ordering, while merchant, category, and account sort the complete rule-adjusted display projection before selecting each 50-row page.
The previous silent 4,000-row rule-aware cutoff is gone, failed chunks no longer appear as successful empty results, and every financial query remains explicitly owner-scoped.
No migration or exchange-rate handling was added because this ledger is USD-only.

Verification passed with repository-wide lint, TypeScript, unit tests, the production build, and `tests/e2e/transactions.spec.ts` against a disposable Supabase user with 56 seeded transactions.
The browser journey covered all five sort fields in both directions, complete ordering across two pages, merchant-rule display values, staged Apply behavior, saved-view restoration, Back and Forward, client navigation without reload, mobile controls, Escape handling, and focus restoration.

## Older sessions

Finished phase programs and session notes from 2026-07-05 through 2026-08-09 are
in [`archive/HANDOFF-2026-07-to-08.md`](HANDOFF-2026-07-to-08.md).
Nothing there is pending.

## 2026-10-01: reference adoption 1.4

Current branch: `feat/import-history`, based on `feat/import-profiles` at `6820c96`.
This keeps the dependency stack at two branches while the wizard stack awaits owner merge approval.
The read-only history page is under Settings > Data, behind `importHistory: false`.
Preview snapshots layout name and flags; a service-only RPC finalizes committed review state and history together after existing ledger writes succeed.
History never labels an upsert count as newly inserted transactions, and old metadata stays unknown.
The migration only adds metadata columns and revokes direct client writes on import tables; it does not rewrite existing user data and has not been applied to production.
Reference behavior was read at Securo commit `76065dbcfa7cbba4479cd0835ae1a3560748fc36`; no code, assets, copy, fixtures, rates, or styling were reused.
Signed-in browser and full Supabase integration remain deferred under the owner's Option B approval.

Local validation passed: lint, TypeScript, 494 suites / 5,494 tests, and coverage 98.45% statements / 96.15% branches / 98.59% functions / 99.57% lines.
Synthetic PostgreSQL regression checks and `scripts/check-rls.sql` passed on the isolated localhost database.
Four Chromium component fixtures passed in both themes at 375px/1440px, including keyboard pagination, empty/legacy states, overflow, and axe checks.
The mobile screenshot was visually reviewed.
The fixture substitutes framework navigation and uses synthetic data, so this is not signed-in end-to-end evidence.
`graphify update .` completed; the optional SQL parser remains unavailable.
Next: open a draft PR against `feat/import-profiles`, verify its hosted checks, and continue with item 2.1.
