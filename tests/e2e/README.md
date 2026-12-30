# FundFlow E2E suite

Browser end-to-end tests (Playwright). Specs are `*.spec.ts` so the vitest
unit runner (`tests/**/*.test.ts`) never collides with them.

## Isolated component checks

`npm run test:ui` renders the real command palette with application CSS and synthetic commands in Chromium.
It requires no application server or database credentials.
The checks cover keyboard visibility, focus, filtering, navigation, responsive overflow, and automated accessibility in both themes.
The dedicated configuration is `playwright.ui.config.ts` and the tests live in `tests/browser/`.

## Database safety

Every suite that creates users or financial rows requires `TEST_SUPABASE_URL` to match the configured `NEXT_PUBLIC_SUPABASE_URL` for an approved disposable project.
The shared fixture and standalone suites enforce this before constructing privileged clients, even if a suite only checks whether credentials exist.
Missing approval, a different target, or a designated production target causes a refusal.
Credentials alone are not authorization to run destructive acceptance tests.

## Running

```bash
# Against a local dev server (starts `npm run dev` for you; needs .env.local
# with Supabase + Plaid sandbox keys; reuses a dev server that's already up):
npm run test:e2e

# Against any deployment (no server started):
E2E_BASE_URL=https://fund-flow-swart.vercel.app npm run test:e2e

# First time only — install the browser:
npx playwright install chromium
```

## What's covered today (smoke, no auth required)

- `/` redirects signed-out visitors to `/login`
- `/login` renders the sign-in form
- Security headers from `proxy.ts`: nonce-based CSP with `strict-dynamic`,
  `x-content-type-options: nosniff`, `referrer-policy`
- Unauthenticated `/dashboard` redirects to `/login`
- Unauthenticated `POST /api/plaid/sync` and `GET /api/export/csv` are rejected

## Authenticated golden path — `golden-path.spec.ts`

Runs only when credentials are supplied (skips cleanly otherwise):

```bash
E2E_EMAIL=e2e@example.com E2E_PASSWORD=... npm run test:e2e
# add E2E_PLAID=1 to also exercise the Plaid Link sandbox connect flow
```

Covered: sign-in → dashboard (command-center heading + Safe to spend /
Emergency runway / Next paycheck tiles, or the connect CTA on a fresh
account), transactions ledger, settings sections, CSV export privacy
contract (`date,merchant,amount,category` — or the 403 opt-out), the
privacy-blur toggle, and (gated by `E2E_PLAID=1`) connecting a sandbox bank
via Plaid Link with `user_good`/`pass_good`. The Plaid spec is best-effort —
Link's iframe UI changes without notice, so drift there usually means Plaid
changed Link, not that the app broke.

The account must exist already and must **not** have TOTP enrolled (the
sign-in spec stops at the password step). Never point it at real data.

## Accounts page: `accounts.spec.ts`

This suite provisions two throwaway Supabase Auth users and deletes them after the run.
It creates one shared household account, then uses the demo and manual-account APIs to build the owner view.
It verifies grouping, net worth, daily-history disclosure, filters, household ownership, saved visibility, and the exact accounts CSV header.
It checks 1440 by 900, 768 by 1024, and 390 by 844 in light and dark themes.
It also enforces 44 px touch targets, no horizontal overflow, and a clean application error surface.

Set `ACCOUNTS_E2E_SCREENSHOT_DIR` to retain all six full-page visual captures:

```bash
ACCOUNTS_E2E_SCREENSHOT_DIR=/tmp/fundflow-accounts-e2e npm run test:e2e -- tests/e2e/accounts.spec.ts
```

The suite requires `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `SUPABASE_SECRET_KEY`.
It skips cleanly when those credentials are absent.
Never point the suite at a project where temporary Auth users are not acceptable.

## Current state

CI has no test account, so on pull requests only the signed-out checks run: 12 pass and 58 skip.

Signed-in specs were run on 2026-12-30 against [a local stack](../../docs/QA.md#local-test-stack) and many failed on outdated expectations:

- Account labels now read `••2002`, and some links were renamed or moved.
- Some headings now appear twice, so a plain text match finds two elements.
- Saved screenshots predate the current design.
- `/_vercel/insights/script.js` returns 404 outside Vercel and trips the console check.
- Specs written for fixed summer dates need the server clock set to match.

The app bugs found this way are fixed. Repair the specs before relying on them.

## Not covered yet

Each needs a throwaway user created and deleted by the test:

1. Sign up, confirm, and reach the dashboard
2. Turn on MFA, sign out, and resume at the code prompt
3. Refresh twice with no change in transaction count
4. Disconnect a bank and see its data go
5. Delete the account and fail to sign in again
6. Revoke a session in one tab and be signed out in another
