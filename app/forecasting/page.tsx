import { notFound } from "next/navigation";
import AppShell from "@/components/shell/AppShell";
import ManualAssetNotice from "@/components/accounts/ManualAssetNotice";
import PageHeader from "@/components/shell/PageHeader";
import AssumptionsPanel from "@/components/forecasting/AssumptionsPanel";
import MilestonesPanel from "@/components/forecasting/MilestonesPanel";
import ForecastMethodologyPanel from "@/components/forecasting/ForecastMethodologyPanel";
import MonteCarloPanel from "@/components/forecasting/MonteCarloPanel";
import Panel from "@/components/ui/Panel";
import TaxBucketSummary from "@/components/investments/TaxBucketSummary";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { formatCurrency } from "@/lib/format";
import { dateKeyInTimezone } from "@/lib/report-period";
import { computeForecastMilestones, forecastNetWorth, parseForecastAssumptions, parseMonteCarloOptions } from "@/lib/forecasting";
import type { ForecastStartingGaps } from "@/lib/forecasting";
import LifeEventsPanel from "@/components/forecasting/LifeEventsPanel";
import type { LifeEvent } from "@/lib/life-events";
import { loadForecastPageData } from "@/lib/forecasting-data";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export const metadata = {
  title: "Forecasting",
};

function pluralAccounts(count: number): string {
  return count === 1 ? "1 account" : `${count} accounts`;
}

/**
 * Names what the balance sheet left out, so the page can say so rather than
 * projecting from a silently incomplete starting point (a zeroed unknown
 * balance reads as a real $0).
 */
function describeStartingPointGaps(gaps: ForecastStartingGaps): string[] {
  const notes: string[] = [];
  if (gaps.excludedFromNetWorth > 0) {
    notes.push(`${pluralAccounts(gaps.excludedFromNetWorth)} you excluded from net worth`);
  }
  if (gaps.unknownBalance > 0) {
    notes.push(`${pluralAccounts(gaps.unknownBalance)} with no reported balance`);
  }
  if (gaps.foreignCurrencies.length > 0) {
    notes.push(`balances in ${gaps.foreignCurrencies.join(", ")} (no exchange rate)`);
  }
  return notes;
}

export default async function ForecastingPage({ searchParams }: Readonly<PageProps>) {
  if (!isFeatureEnabled("forecastingPage")) notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) notFound();

  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone")
    .eq("id", user.id)
    .maybeSingle();

  const today = dateKeyInTimezone(new Date(), profile?.timezone);
  const [{ startingState, defaults, monthlyExpenses, earmarkedCapital, taxSummary }, params] = await Promise.all([
    loadForecastPageData(supabase, user.id, today),
    searchParams,
  ]);
  const assumptions = parseForecastAssumptions(params, defaults);
  const monteCarloOptions = parseMonteCarloOptions(params);
  // Say what the balance sheet left out rather than projecting from a silently
  // incomplete starting point (a zeroed unknown balance reads as a real $0).
  const startingPointNotes = describeStartingPointGaps(startingState.gaps);
  const currentNetWorth = startingState.cash + startingState.investments - startingState.liabilities;
  const points = forecastNetWorth(startingState, assumptions);
  const milestones = computeForecastMilestones(startingState, assumptions, monthlyExpenses, earmarkedCapital.total);
  const fireCapital = Math.max(0, currentNetWorth - earmarkedCapital.total);
  const { data: lifeEventRows, error: lifeEventsError } = await supabase
    .from("life_events")
    .select("id, event_type, start_month, amount, duration_months, label")
    .eq("user_id", user.id)
    .order("start_month");
  if (lifeEventsError) throw lifeEventsError;
  const lifeEvents = (lifeEventRows ?? []).map((row) => ({
    id: row.id as string,
    type: row.event_type as LifeEvent["type"],
    startMonth: row.start_month as number,
    amount: Number(row.amount),
    durationMonths: row.duration_months as number | null,
    label: (row.label as string | null) ?? null,
  }));

  return (
    <AppShell active="forecasting" email={user.email}>
      <div className="space-y-6">
        <PageHeader
          title="Forecasting"
          description="A projection, not a prediction: three scenarios compounding your own assumptions forward. Nothing here is a guarantee or a statistical forecast."
        />

        <ManualAssetNotice />
        <Panel padding="lg">
          <h2 className="mb-3 card-title">Starting point</h2>
          <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs text-muted">Cash</dt>
              <dd className="metric-value text-lg font-bold">{formatCurrency(startingState.cash)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Investments</dt>
              <dd className="metric-value text-lg font-bold">{formatCurrency(startingState.investments)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Liabilities</dt>
              <dd className="metric-value text-lg font-bold">{formatCurrency(startingState.liabilities)}</dd>
            </div>
          </dl>
          <p className="mt-3 text-sm text-muted">
            Net worth today: {" "}<span className="money font-semibold text-foreground">{formatCurrency(currentNetWorth)}</span>
          </p>
          {earmarkedCapital.total > 0 && (
            <p className="mt-2 text-sm text-muted">
              Earmarked for funded goals: <span className="money font-semibold text-foreground">-{formatCurrency(earmarkedCapital.total)}</span>{" "}
              (<span className="money">{formatCurrency(earmarkedCapital.emergency)}</span> emergency, <span className="money">{formatCurrency(earmarkedCapital.sinking)}</span> sinking-style) · FIRE capital: <span className="money font-semibold text-foreground">{formatCurrency(fireCapital)}</span>
            </p>
          )}
          {startingPointNotes.length > 0 && (
            <p className="mt-2 text-sm text-muted">
              Not counted in this starting point: {startingPointNotes.join("; ")}.
            </p>
          )}
        </Panel>

        <Panel padding="lg">
          <AssumptionsPanel assumptions={assumptions} defaults={defaults} />
        </Panel>
        {taxSummary && <Panel title="Starting investment tax treatments"><TaxBucketSummary summary={taxSummary} /><p className="mt-3 text-xs text-muted">Uses included investment account balances, not holdings values. Unknown currency is omitted here even when the legacy starting-point calculation assumes USD. Edit classifications in Investments. These buckets do not change the scenario&apos;s return or tax assumptions.</p></Panel>}

        <LifeEventsPanel
          basePoints={points}
          monthlySavings={assumptions.monthlySavings}
          currentNetWorth={currentNetWorth}
          currency="USD"
          initialEvents={lifeEvents}
          milestones={milestones}
        />

        <ForecastMethodologyPanel monthlyExpenses={monthlyExpenses} earmarkedCapital={earmarkedCapital.total} />
        {isFeatureEnabled("forecastingMonteCarlo") && (
          <MonteCarloPanel startingState={startingState} assumptions={assumptions} options={monteCarloOptions} />
        )}

        <Panel padding="lg">
          <MilestonesPanel milestones={milestones} horizonMonths={assumptions.horizonMonths} />
        </Panel>

      </div>
    </AppShell>
  );
}
