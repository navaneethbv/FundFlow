# FundFlow session handoff

The latest state, for whoever picks this up next.
Open work is in [TODO](TODO.md). Earlier sessions are in [the archive](archive/HANDOFF-2026-08-to-12.md).

## 2027-01-01: monthly backup configuration failure

Run `53171450445` failed with 29 `BackupDeliveryUncertainError` results. Read-only Vercel configuration inspection confirmed `SMTP_FROM` is absent; the production journal has 29 January send boundaries and no completion markers. The original runtime logs have expired under the hosting plan, so historical delivery outcomes cannot be inferred from those markers alone.

Added a production SMTP preflight before any profile collection or delivery claims. Missing sender/transport settings return `503 SMTP_NOT_CONFIGURED` and leave the journal untouched. Regression coverage verifies no archive, send, or claim occurs and a corrected configuration can succeed. Existing uncertain-delivery protection is unchanged. No production journal rows were modified and no backup emails were triggered.

Delivery remains blocked until a verified sender is configured and the existing January records are reconciled. The October provider restriction and reserved-domain test accounts remain relevant; see TODO. Dependency freshness was checked; unrelated UI and breaking toolchain updates are outside this incident fix.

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
