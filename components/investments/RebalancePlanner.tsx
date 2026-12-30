"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import Field from "@/components/ui/Field";
import FormMessage from "@/components/ui/FormMessage";
import Input from "@/components/ui/Input";
import Panel from "@/components/ui/Panel";
import ScrollableRegion from "@/components/ui/ScrollableRegion";
import { formatCurrency } from "@/lib/format";
import {
  buildRebalancePlan,
  DEFAULT_BAND,
  TARGET_CLASSES,
  validateAllocationTargets,
  type AllocationTargets,
  type TargetClass,
} from "@/lib/portfolio-targets";
import { createClient } from "@/lib/supabase/client";

type Weights = ReadonlyMap<TargetClass, string>;

function toFields(targets: AllocationTargets | null): Weights {
  const stored = new Map<string, number>(Object.entries(targets?.weights ?? {}));
  return new Map(TARGET_CLASSES.map((label) => [label, String(stored.get(label) ?? 0)]));
}

/** An empty or half-typed field is invalid, never a silent zero. */
function toNumber(raw: string): number {
  return raw.trim() === "" ? Number.NaN : Number(raw);
}

/** Merges into the stored JSON so other preferences in it are preserved. */
async function saveTargets(targets: AllocationTargets): Promise<string | null> {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return "Sign in again to save your targets.";
  const { data: profile, error: readError } = await supabase
    .from("profiles")
    .select("dashboard_prefs")
    .eq("id", auth.user.id)
    .maybeSingle();
  if (readError) return "Could not save your targets. Try again.";
  const stored: unknown = profile?.dashboard_prefs;
  const current = stored && typeof stored === "object" && !Array.isArray(stored) ? stored : {};
  const { error } = await supabase
    .from("profiles")
    .update({ dashboard_prefs: { ...current, allocationTargets: targets } })
    .eq("id", auth.user.id);
  return error ? "Could not save your targets. Try again." : null;
}

function signed(value: number, suffix: string): string {
  return `${value > 0 ? "+" : ""}${value.toFixed(1)}${suffix}`;
}

function tradeLabel(label: TargetClass, trade: number, currency: string): string {
  if (trade === 0) return "No change";
  // Cash is kept or spent, never bought or sold.
  const [increase, decrease] = label === "Cash" ? ["Keep", "Use"] : ["Buy", "Sell"];
  return `${trade > 0 ? increase : decrease} ${formatCurrency(Math.abs(trade), currency)}`;
}

function PlanTable({ targets, subtotals, currency }: Readonly<{
  targets: AllocationTargets;
  subtotals: { label: string; subtotal: number }[];
  currency: string;
}>) {
  const [cash, setCash] = useState("");
  const [allowSelling, setAllowSelling] = useState(false);
  const newCash = cash.trim() === "" ? 0 : Number(cash);
  const validCash = Number.isFinite(newCash) && newCash >= 0;
  const plan = buildRebalancePlan({ subtotals, targets, newCash: validCash ? newCash : 0, allowSelling });
  const drifted = plan.rows.filter((row) => row.outsideBand);
  const driftList = drifted.map((row) => `${row.label} (${signed(row.driftPct, " pts")})`).join(", ");

  return (
    <div className="space-y-4">
      <p className="text-sm">
        {drifted.length === 0
          ? `Every class is within ${targets.band} points of its target.`
          : `Outside the ${targets.band}-point band: ${driftList}.`}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={`New money to invest (${currency})`} htmlFor="rebalance-cash"
          error={validCash ? undefined : "Enter zero or more."}>
          <Input id="rebalance-cash" type="number" inputMode="decimal" min={0} step="0.01" placeholder="0"
            value={cash} onChange={(event) => { setCash(event.target.value); }} />
        </Field>
        <label className="flex min-h-11 items-center gap-3 self-end text-sm font-semibold">
          <input type="checkbox" checked={allowSelling} className="h-5 w-5 accent-[var(--accent)]"
            onChange={(event) => { setAllowSelling(event.target.checked); }} />
          <span>Allow selling to reach the targets</span>
        </label>
      </div>
      <ScrollableRegion label="Allocation compared with targets" className="overflow-x-auto">
        <table className="w-full min-w-[34rem] text-sm">
          <caption className="sr-only">Allocation compared with targets</caption>
          <thead>
            <tr className="border-b border-panel-border text-left text-xs text-muted">
              <th scope="col" className="py-2 pr-3 font-semibold">Class</th>
              <th scope="col" className="py-2 pr-3 text-right font-semibold">Now</th>
              <th scope="col" className="py-2 pr-3 text-right font-semibold">Target</th>
              <th scope="col" className="py-2 pr-3 text-right font-semibold">Drift</th>
              <th scope="col" className="py-2 pr-3 text-right font-semibold">Change</th>
              <th scope="col" className="py-2 text-right font-semibold">After</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {plan.rows.map((row) => (
              <tr key={row.label} className="border-b border-panel-border/70">
                <th scope="row" className="py-2 pr-3 text-left font-medium">{row.label}</th>
                <td className="py-2 pr-3 text-right">{row.currentPct.toFixed(1)}%</td>
                <td className="py-2 pr-3 text-right">{row.targetPct.toFixed(1)}%</td>
                <td className={`py-2 pr-3 text-right ${row.outsideBand ? "font-semibold" : "text-muted"}`}>
                  {signed(row.driftPct, " pts")}
                </td>
                <td data-money className="py-2 pr-3 text-right">{tradeLabel(row.label, row.trade, currency)}</td>
                <td className="py-2 text-right">{row.afterPct.toFixed(1)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollableRegion>
      {!allowSelling && newCash === 0 && drifted.length > 0 && (
        <p className="text-xs text-muted">Enter new money, or allow selling, to see how to get back to your targets.</p>
      )}
      {plan.unclassified > 0 && (
        <p className="text-xs text-muted">
          <span data-money>{formatCurrency(plan.unclassified, currency)}</span> in holdings without a known class is left out.
        </p>
      )}
      <p className="text-xs text-muted">
        Arithmetic from the targets you chose, not investment advice. Taxes, fees, and minimum purchases are not included.
      </p>
    </div>
  );
}

export default function RebalancePlanner({ initial, subtotals, currency }: Readonly<{
  initial: AllocationTargets | null;
  subtotals: { label: string; subtotal: number }[];
  currency: string;
}>) {
  const [targets, setTargets] = useState(initial);
  const [editing, setEditing] = useState(initial === null);
  const [weights, setWeights] = useState(() => toFields(initial));
  const [band, setBand] = useState(String(initial?.band ?? DEFAULT_BAND));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const sum = TARGET_CLASSES.reduce((total, label) => total + (toNumber(weights.get(label) ?? "") || 0), 0);

  function fillCurrentMix() {
    const plan = buildRebalancePlan({
      subtotals, newCash: 0, allowSelling: false,
      targets: { band: 0, weights: Object.fromEntries(TARGET_CLASSES.map((label) => [label, 0])) as AllocationTargets["weights"] },
    });
    const rounded = plan.rows.map((row) => ({ label: row.label, pct: Math.round(row.currentPct) }));
    // Whole percentages rarely add to 100, so the largest class absorbs the rest.
    const largest = rounded.toSorted((a, b) => b.pct - a.pct)[0];
    if (largest) largest.pct += 100 - rounded.reduce((total, row) => total + row.pct, 0);
    const byLabel = new Map(rounded.map((row) => [row.label, row.pct]));
    setWeights(new Map(TARGET_CLASSES.map((label) => [label, String(byLabel.get(label) ?? 0)])));
  }

  async function submit(event: React.SyntheticEvent) {
    event.preventDefault();
    setStatus("");
    const result = validateAllocationTargets({
      band: toNumber(band),
      weights: Object.fromEntries(TARGET_CLASSES.map((label) => [label, toNumber(weights.get(label) ?? "")])),
    });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError("");
    setSaving(true);
    try {
      const failure = await saveTargets(result.value);
      if (failure) {
        setError(failure);
        return;
      }
      setTargets(result.value);
      setEditing(false);
      setStatus("Targets saved.");
    } catch {
      setError("Could not save your targets. Try again.");
    } finally {
      setSaving(false);
    }
  }

  function cancel() {
    setWeights(toFields(targets));
    setBand(String(targets?.band ?? DEFAULT_BAND));
    setError("");
    setEditing(false);
  }

  return (
    <Panel title="Targets and rebalancing" padding="lg" action={!editing && targets ? (
      <Button type="button" variant="secondary" size="sm" onClick={() => { setStatus(""); setEditing(true); }}>Edit targets</Button>
    ) : undefined}>
      {editing ? (
        <form onSubmit={event => { void submit(event); }} className="space-y-4">
          <p className="text-sm text-muted">Choose the mix you want to hold. The planner shows how far you have drifted and what would bring you back.</p>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {TARGET_CLASSES.map((label) => (
              <Field key={label} label={`${label} %`} htmlFor={`target-${label}`}>
                <Input id={`target-${label}`} type="number" inputMode="decimal" min={0} max={100} step="0.1"
                  value={weights.get(label) ?? ""}
                  onChange={(event) => { setWeights((current) => new Map(current).set(label, event.target.value)); }} />
              </Field>
            ))}
          </div>
          <p className="text-sm tabular-nums">Total: <span className="font-semibold">{Number(sum.toFixed(2))}%</span></p>
          <div className="max-w-48">
            <Field label="Drift band (points)" htmlFor="target-band" hint="Flag a class past this distance.">
              <Input id="target-band" type="number" inputMode="decimal" min={0} max={50} step="0.5"
                value={band} onChange={(event) => { setBand(event.target.value); }} />
            </Field>
          </div>
          <FormMessage message={error} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save targets"}</Button>
            <Button type="button" variant="secondary" onClick={fillCurrentMix}>Use my current mix</Button>
            {targets && <Button type="button" variant="ghost" onClick={cancel}>Cancel</Button>}
          </div>
        </form>
      ) : (
        targets && <PlanTable targets={targets} subtotals={subtotals} currency={currency} />
      )}
      <FormMessage type="status" message={status} className="mt-3" />
    </Panel>
  );
}
