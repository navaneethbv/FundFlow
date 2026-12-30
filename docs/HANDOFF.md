# FundFlow session handoff

The latest state, for whoever picks this up next.
Open work is in [TODO](TODO.md). Earlier sessions are in [the archive](archive/HANDOFF-2026-08-to-12.md).

## 2026-12-30 planning and budget review

Budget suggestions now use only active, undismissed outflows for recurring expenses. Amortization validates calendar dates and computes interest from principal cents. Retirement calculations preserve small returns near zero. No schema changes are required.

## 2026-12-30: hidden features tested, docs refreshed

[PR #260](https://github.com/navaneethbv/FundFlow/pull/260) holds this work and [the comparison with Sure](reviews/2026-12-30-correctness-and-sure-features.md).

**Tested.** 50 of the 53 hidden features were turned on against a local Supabase stack with demo data.
Every page was opened, and the main save actions were run as the owner and, where it matters, as a second user.
[The flag guide](FEATURE_FLAGS.md) records the result for each feature.

**Fixed.**

| Problem | Who it affected |
| --- | --- |
| A conflicting save never returned and held a database connection | Everyone, through statement reconciliation |
| Budget page crashed when an account had no currency | Everyone |
| Dashboard re-rendered on every load because of mismatched chart labels | Everyone |
| A new Supabase project refused every query | New installs |
| Rules failed over long date ranges, with a blank error | `compoundRules` |
| Mortgages with a payment rounded to the cent were rejected | `mortgageEquity` |
| Two checkboxes on each transaction row | `transactionReview` with `bulkEdit` |
| Transactions page scrolled sideways on tablets | Hidden features on |
| Integration tests could not reach any database | Developers |

**Production database.** The three December 30 migrations are applied and verified.
The conflict fix changed all nine functions, and the grants migration left existing permissions unchanged.
Production records `transaction_datetime` as `20261116171302` while the file is `20261025090000`. The SQL is safe to run twice.

**To resume.** Run the app against a local stack as described in [the QA runbook](QA.md#local-test-stack).
