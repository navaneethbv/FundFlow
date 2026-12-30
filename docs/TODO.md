# FundFlow: open work

Open items only, checked against the code on 2026-12-30.
Shipped work and older checkpoints are in [the archive](archive/README.md); hidden features are in [the flag guide](FEATURE_FLAGS.md).

## Needs the owner

- **Monthly backups are failing.**
  Every run listed from September to December 2026 failed; the December 2 run reported 29 users, 0 sent, 29 failed.
  The app reaches the send step and then cannot confirm delivery.
  The October investigation traced this to the email provider rejecting recipients until a sender domain is verified.
  Verify a domain with the provider, set `SMTP_FROM` to it, then reconcile the delivery journal before retrying ([how](ARCHITECTURE.md#subsystem-invariants-in-full)).
- **Apply two migrations to production**, in this order:
  1. `20261230060000_conflict_errors_without_retry.sql` stops a save conflict from hanging ([why](ARCHITECTURE.md#conflicting-writes)). It works with the old and new app code.
  2. `20261230060100_explicit_data_api_grants.sql` should change nothing in production. New Supabase projects need it.
- **Choose which hidden features to turn on.** See [the flag guide](FEATURE_FLAGS.md).
- **Add a CI test account.** Without `E2E_EMAIL` and `E2E_PASSWORD`, CI skips 58 of the 70 full-app browser tests. The account must hold no real data and have no MFA.
- **Move to a custom domain.** Security software has flagged the shared `vercel.app` address as phishing. Update `NEXT_PUBLIC_APP_URL` when it moves.
- **Check two optional services in Vercel.** Web push needs a freshly generated VAPID pair; the pair once shown in a pull request must not be used. Real card APRs need the Plaid Liabilities product and `PLAID_LIABILITIES_ENABLED=1`; until then the app assumes 22%.
- **Decide on open signup.** Anyone can currently create an account unless signup is restricted in Supabase; the setting itself has not been verified.

## Known gaps in the code

- **Splits are not saved atomically.** `app/api/transactions/annotate/route.ts` deletes the old splits and then inserts the new ones, so a failure between the two loses them.
- **Restore is off.** `backupRestore` must treat bank-synced tables as non-restorable, restore only what the user wrote, run in one database transaction, and limit archive size.
- **Reports-only household members have no page.** The role and `/api/household/aggregates` exist, but nothing in the app opens the report. Keep `householdReportsOnly` off.
- **Budget suggestions include dismissed recurring items** (`lib/budget-data.ts`).
- **`/api/import/csv` has no caller in the app.** Remove it or give it one.
- **No "revoke all integrations" action.** API tokens are revoked one at a time, or by a password change or MFA removal.
- **Signed-in browser specs are out of date.** On a local Supabase stack many fail on renamed labels, duplicate headings, or old screenshots. The failures examined that were real app bugs are fixed. The first failure in each spec was reviewed, not every later step. See [the browser test guide](../tests/e2e/README.md).

## Not verified

- Hidden features against real bank data. They were tested with demo data on a local stack.
- Net worth history, investment history, and dividends against real accounts after the December changes deploy.
- Live Plaid, push, and email delivery.
- Whether every connected bank is currently healthy: check Settings → Connections (needs `connectionHealth`) or Settings → Accounts.

## Not planned without a decision

| Item | What it needs |
| --- | --- |
| Investment benchmark comparison | A licensed market-data source |
| Currency conversion | A licensed exchange-rate source |
| More bank, brokerage, or crypto connectors | Provider accounts and cost approval |
| Native mobile apps | A separate project |
| ESLint 10, TypeScript 7, `@types/node` above 22 | Toolchain support; Node stays on 22 |
