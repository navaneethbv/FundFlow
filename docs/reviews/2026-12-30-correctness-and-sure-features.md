# Correctness review and Sure feature comparison, 2026-12-30

Reviewed against `c6386cc`. Compared with [we-promise/sure](https://github.com/we-promise/sure).
Sure is AGPL-3.0 and FundFlow is Apache-2.0, so only ideas were taken: no Sure code, assets, or translations were copied.

## Defects fixed

| Defect | Effect | Fix |
| --- | --- | --- |
| PostgREST returns at most 1,000 rows, whatever `.limit()` asks for | Long histories lost rows, usually the newest days: net worth chart, investment history, goal funding, forecasting, merchants, refunds, tax CSV. In category guessing, a missed annotation could let a guess replace the owner's own category | `lib/paged-query.ts` reads every page |
| Long id lists in one request URL | Tax export, price changes, and investment sync could fail on large sets | Ids are split into chunks |
| One brokerage failing to sync | Its whole value vanished from that day's portfolio total and showed as a loss; a newly linked account showed as a gain | Values carry forward per account, and accounts joining or leaving count as money moved, not performance |
| Investment change always labelled "today" | Stale valuations looked current | The label names the date it is measured from |
| Net worth range offered days that were not loaded | "Last 365 days" showed 30 | Longer ranges load the data |
| Filtered account group kept the unfiltered 30-day change | Total and change described different accounts | Both come from the visible rows |
| Refund review ignored query errors | A failed read looked like "nothing to review" | The error is reported |

## Built from the comparison

| Idea | Where | Rollout |
| --- | --- | --- |
| Allocation targets, drift, and rebalancing | Investments | On |
| Dividends and interest over 12 months | Investments | On |
| Retirement plan with pensions, depletion age, and earliest workable age | Planning tools | On |
| Bank fees, uncovered bill, recurring share of income, and net worth milestone insights | Notifications | Behind `insightGenerators`; its migration is applied to production |

## Already present in FundFlow

Many Sure features exist here but are off by default, including the import wizard, compound rules, bulk edit, transaction details, statement storage, subscription catalog, merchants, loan details, and tax buckets.
Their test results are in [the flag guide](../FEATURE_FLAGS.md). This review did not change any default.

## Not built

| Sure feature | What it needs |
| --- | --- |
| Historical exchange rates and one combined currency | A licensed rate source |
| More bank, brokerage, and crypto connectors | Provider accounts, keys, and cost approval |
| Native mobile apps | Separate projects |
| Open-ended AI chat over transactions | Conflicts with the rule that only aggregates leave the app |
| Realized gains and tax lots | Lot-level cost data that Plaid does not reliably provide |
| Per-bill payment tracking and goal pledges | New tables and an ownership design |
| Broader write API and more rule actions | A token-scope and audit design |

## Verification

Unit tests, type check, lint, production build, palette check, and component browser tests at 375px and 1440px in light and dark.
Every migration, including the new one, was applied to an empty PostgreSQL 16 with stand-ins for the Supabase schemas, and `scripts/check-rls.sql` passed.
A later pass ran the app signed in on a local Supabase stack; [the handoff](../HANDOFF.md) lists what it found.
Not verified: live Plaid data and signed-in production pages.
