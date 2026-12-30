/**
 * Allocation targets and the trades that move a portfolio toward them.
 *
 * Pure arithmetic over asset-class totals. It works in whole cents so the
 * suggested amounts always add up to exactly the money being placed. It is a
 * calculator for targets the user chose, not a recommendation of what to own.
 */

export const TARGET_CLASSES = ["Stocks", "Funds", "Bonds", "Cash", "Crypto", "Other"] as const;
export type TargetClass = (typeof TARGET_CLASSES)[number];

export interface AllocationTargets {
  /** Percent per class. Sums to 100. */
  weights: Record<TargetClass, number>;
  /** Percentage points a class may drift before it is flagged. */
  band: number;
}

export interface RebalanceRow {
  label: TargetClass;
  current: number;
  currentPct: number;
  targetPct: number;
  driftPct: number;
  outsideBand: boolean;
  /** Positive = buy, negative = sell. */
  trade: number;
  afterPct: number;
}

export interface RebalancePlan {
  rows: RebalanceRow[];
  /** Classified holdings plus new cash. */
  total: number;
  /** Holdings with no known class, left out of every weight. */
  unclassified: number;
}

export const DEFAULT_BAND = 5;
const PERCENT_TOLERANCE = 0.001;

/** Returns valid targets, or an explanation the form can show. */
export function validateAllocationTargets(
  input: unknown,
): { ok: true; value: AllocationTargets } | { ok: false; error: string } {
  if (!input || typeof input !== "object") return { ok: false, error: "Enter a target for each class." };
  const { weights, band } = input as { weights?: Record<string, unknown>; band?: unknown };
  if (!weights || typeof weights !== "object") return { ok: false, error: "Enter a target for each class." };
  const clean = {} as Record<TargetClass, number>;
  for (const label of TARGET_CLASSES) {
    const weight = weights[label] ?? 0;
    if (typeof weight !== "number" || !Number.isFinite(weight) || weight < 0 || weight > 100) {
      return { ok: false, error: `${label} must be between 0 and 100%.` };
    }
    clean[label] = weight;
  }
  const sum = TARGET_CLASSES.reduce((total, label) => total + clean[label], 0);
  if (Math.abs(sum - 100) > PERCENT_TOLERANCE) {
    return { ok: false, error: `Targets add up to ${Number(sum.toFixed(2))}%. They must add up to 100%.` };
  }
  if (typeof band !== "number" || !Number.isFinite(band) || band < 0 || band > 50) {
    return { ok: false, error: "The drift band must be between 0 and 50 points." };
  }
  return { ok: true, value: { weights: clean, band } };
}

/** Reads targets out of the stored preferences JSON; anything malformed is "not set". */
export function readAllocationTargets(dashboardPrefs: unknown): AllocationTargets | null {
  if (!dashboardPrefs || typeof dashboardPrefs !== "object") return null;
  const result = validateAllocationTargets((dashboardPrefs as Record<string, unknown>).allocationTargets);
  return result.ok ? result.value : null;
}

/** Splits `amount` cents by weight, giving leftover cents to the largest remainders. */
function splitCents(amount: number, weights: number[]): number[] {
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
  if (weightSum <= 0) return weights.map(() => 0);
  const exact = weights.map((weight) => (amount * weight) / weightSum);
  const parts = exact.map(Math.floor);
  let left = amount - parts.reduce((sum, part) => sum + part, 0);
  const order = exact
    .map((value, index) => ({ index, remainder: value - parts[index]! }))
    .filter(({ index }) => weights[index]! > 0)
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (const { index } of order) {
    if (left <= 0) break;
    parts[index]! += 1;
    left -= 1;
  }
  return parts;
}

const cents = (value: number) => Math.round(value * 100);
const percent = (part: number, whole: number) =>
  whole > 0 ? Math.round((part / whole) * 10_000) / 100 : 0;

/**
 * `allowSelling: false` only places `newCash`, shared between the underweight
 * classes in proportion to how far below target each one is.
 */
export function buildRebalancePlan(input: {
  subtotals: { label: string; subtotal: number }[];
  targets: AllocationTargets;
  newCash: number;
  allowSelling: boolean;
}): RebalancePlan {
  const byLabel = new Map(input.subtotals.map((group) => [group.label, cents(group.subtotal)]));
  const current = TARGET_CLASSES.map((label) => Math.max(0, byLabel.get(label) ?? 0));
  const held = current.reduce((sum, value) => sum + value, 0);
  const newCash = Math.max(0, cents(input.newCash));
  const total = held + newCash;
  const weights = TARGET_CLASSES.map((label) => input.targets.weights[label]);
  const gaps = splitCents(total, weights).map((target, index) => target - current[index]!);
  const trades = input.allowSelling
    ? gaps
    : splitCents(newCash, gaps.map((gap) => Math.max(0, gap)));

  return {
    rows: TARGET_CLASSES.map((label, index) => {
      const currentPct = percent(current[index]!, held);
      const driftPct = Math.round((currentPct - weights[index]!) * 100) / 100;
      return {
        label,
        current: current[index]! / 100,
        currentPct,
        targetPct: weights[index]!,
        driftPct,
        outsideBand: held > 0 && Math.abs(driftPct) > input.targets.band,
        trade: trades[index]! / 100,
        afterPct: percent(current[index]! + trades[index]!, total),
      };
    }).filter((row) => row.current > 0 || row.targetPct > 0),
    total: total / 100,
    unclassified: (byLabel.get("Unclassified") ?? 0) / 100,
  };
}
