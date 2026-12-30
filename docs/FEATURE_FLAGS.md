# Hidden features

53 finished features ship turned off. This guide says what each one is, how far it was tested, and what else it needs.
Defaults live in `lib/feature-flags.ts`; changing one is the owner's decision.

Turn features on with a comma-separated list, and put `-` in front of a name to turn one off:

```bash
FUNDFLOW_FEATURE_FLAGS=bulkEdit,undoToasts,-cashFlowPage
```

Set it in the Vercel project settings and redeploy. Removing a name hides the feature again and keeps its data.
Their database migrations are applied to production.

## How they were tested

On 2026-12-30, on a local Supabase stack with demo data. All were on together except `householdReportsOnly`, `liabilitiesSync`, and `backupRestore`.
Every page returned normally with no browser errors.
None has been tested with real bank data, so turn on a few at a time and look at each page.

## Saving works

The main action ran for real and the result was checked. Where a save takes a record id, most were also tried by a second user and refused.

| Flag | What it does | Also needs |
| --- | --- | --- |
| `transactionReview` | Mark transactions reviewed; a stale save is refused |  |
| `bulkEdit` | Edit several transactions at once |  |
| `undoToasts` | Undo a note or tag change |  |
| `quickAddTransaction` | Add a transaction from the ledger |  |
| `transactionCollections` | Group transactions and give the group a budget |  |
| `merchantsPage` | Merge merchant names |  |
| `compoundRules` | Rules with several conditions: preview, save, apply, apply again |  |
| `ruleSuggestions` | Start a rule from a transaction | `compoundRules` |
| `plaidCategoryMappings` | Map bank categories to your own |  |
| `bayesCategorization` | Local category guesses; the demo data produced no guess to save |  |
| `importPreflight` | Check a CSV before importing | `importProfiles` |
| `importHistory` | List past imports |  |
| `importUndo` | Remove exactly one import | `importHistory` |
| `budgetMoves` | Move money between budgets |  |
| `paydaySettings` | Confirm pay schedule |  |
| `paycheckPlanner` | Plan around the next paychecks | `paydaySettings` |
| `recurringPriceHistory` | Price changes; the demo data had none |  |
| `membershipTermsEntry` | Enter card fees and rewards |  |
| `typedManualAssets` | Property, vehicles, and other assets | `assetOwnership`, `historyProvenance` |
| `assetOwnership` | Own a share of an asset | `typedManualAssets`, `historyProvenance` |
| `mortgageEquity` | Home value minus the linked mortgage | the three asset flags, `amortizationEngine` |
| `investmentBasis` | Enter cost basis for a holding |  |
| `investmentTaxBuckets` | Label accounts taxable, deferred, Roth, and so on |  |
| `portfolioLookthrough` | Enter what a fund holds |  |
| `privateLending` | Money lent or borrowed, with payments |  |
| `statementVault` | Store statement PDFs |  |
| `weeklyReview` | Weekly checklist |  |
| `insightGenerators` | Choose which insights to receive |  |

Suggested first group: `transactionReview`, `bulkEdit`, `undoToasts`, `quickAddTransaction`, `importHistory`, `importUndo`.
They improve pages you already use. `transactionReview` starts with every transaction marked "needs review".

## Pages open, saving not tested by hand

| Flag | What it does | Also needs |
| --- | --- | --- |
| `importWizard` | Step-by-step import |  |
| `importProfiles` | Reusable CSV layouts |  |
| `ruleRunHistory` | Log of rule runs |  |
| `transactionDetails` | Detail pane |  |
| `explainableMatchSuggestions` | Reasons beside duplicate, refund, and transfer matches; the demo data had none |  |
| `projectedLedgerRows` | Upcoming items in the ledger |  |
| `transactionCalendar` | Spending calendar |  |
| `billsViews` | Bill list and calendar |  |
| `subscriptionCatalog` | Subscriptions in one list |  |
| `membershipCardValueModel` | Card and membership value |  |
| `membershipCardValueCalculation` | Card value sums | `membershipCardValueModel` |
| `budgetSetupWizard` | Guided budget setup |  |
| `dashboardWidgetLayout` | Reorder dashboard cards |  |
| `amortizationEngine` | Loan schedules; also exercised by mortgage equity |  |
| `loanDetails` | Loan detail on the debt page |  |
| `forecastingMonteCarlo` | Range of forecast outcomes |  |
| `investmentXirr` | Money-weighted return | `historyProvenance` |
| `historyProvenance` | Shows which balances are estimates; also exercised by assets |  |
| `balanceQualityReview` | Review odd balance changes |  |
| `connectionHealth` | Bank connection status |  |
| `insightsFeed` | Insights on the notifications page |  |

## Keep off for now

| Flag | Why |
| --- | --- |
| `mcpEndpoint` | Read-only API for outside tools. Works and refuses bad tokens; turn it on only if you want one. [API](api/aggregates.md) |
| `householdReportsOnly` | No page shows a reports-only member their report |
| `liabilitiesSync` | Each call is billed by Plaid; approve the cost first |
| `backupRestore` | Restore can remove bank-synced data; it needs a redesign ([TODO](TODO.md#known-gaps-in-the-code)) |
