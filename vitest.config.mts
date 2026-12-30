import { defineConfig } from "vitest/config";
import { config } from "dotenv";
import { fileURLToPath } from "node:url";

/**
 * Values set in `env` win over .env.local, so fixed placeholders here made
 * every integration test refuse to run. The configured project is passed
 * through only when a disposable target is named; tests/setup.ts still refuses
 * unless the two match.
 */
function supabaseEnv() {
  const configured = { ...config({ path: ".env.local", processEnv: {}, quiet: true }).parsed, ...process.env };
  const approved = Boolean(configured.TEST_SUPABASE_URL);
  return {
    NEXT_PUBLIC_SUPABASE_URL:
      (approved && configured.NEXT_PUBLIC_SUPABASE_URL) || "https://example.supabase.co",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
      (approved && configured.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) || "build-placeholder",
  };
}

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: {
      // "server-only" throws outside RSC; stub it to a no-op for node tests.
      "server-only": fileURLToPath(
        new URL("./tests/stubs/server-only.ts", import.meta.url),
      ),
    },
  },
  test: {
    environment: "node",
    setupFiles: ["./tests/setup.ts"],
    restoreMocks: true,
    env: {
      ...supabaseEnv(),
      TZ: "UTC",
    },
    include: ["tests/**/*.test.ts", "scripts/**/*.test.ts"],
    // Integration tests hit a shared Supabase project (and its Auth rate limits),
    // so run test files sequentially to avoid cross-file interference.
    fileParallelism: false,
    coverage: {
      provider: "v8",
      reporter: ["text", "text-summary", "lcov"],
      include: [
        "lib/**",
        "app/api/**",
        // Data loaders extracted from pages are logic, not presentation.
        "app/**/_lib/**",
        // Source only: scripts/ also holds .sql (check-rls.sql), which the
        // coverage remapper tries to parse as JS and errors on.
        "scripts/**/*.{ts,mjs,js}",
        "components/charts/**",
        "components/dashboard/metrics.ts",
        "components/dashboard/dashboard-view.ts",
        "components/settings/settings-nav.ts",
        "components/ui/RegisterRow.tsx",
        "components/dashboard/LedgerStrip.tsx",
        "components/accounts/AccountGroup.tsx",
        "components/accounts/NetWorthHero.tsx",
        "components/shell/nav-model.ts",
      ],
      exclude: [
        "lib/types.ts",
        "scripts/backfill-institution-logos.ts",
        // Operational one-off QA harness (drives a browser against a live
        // Supabase project); exercised by hand, not by the unit suite.
        "scripts/qa-large-data.mjs",
        "**/.DS_Store",
        "lib/graphify-out/**",
        "**/graphify-out/**",
      ],
      thresholds: {
        statements: 90,
        branches: 90,
        functions: 90,
        lines: 98,
      },
    },
  },
});
