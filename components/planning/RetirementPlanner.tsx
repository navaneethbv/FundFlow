"use client";

import { useRef, useState } from "react";
import RetirementChart from "@/components/planning/RetirementChart";
import Button from "@/components/ui/Button";
import Field from "@/components/ui/Field";
import FormMessage from "@/components/ui/FormMessage";
import Input from "@/components/ui/Input";
import Panel from "@/components/ui/Panel";
import { formatCurrency } from "@/lib/format";
import {
  projectRetirement,
  retirementInputError,
  type RetirementInputs,
  type RetirementProjection,
} from "@/lib/retirement";

const FIELDS = [
  ["currentAge", "Current age", 1],
  ["retirementAge", "Retirement age", 1],
  ["endAge", "Plan until age", 1],
  ["currentSavings", "Savings and investments today", 1000],
  ["monthlyContribution", "Saved per month until then", 50],
  ["monthlySpending", "Spending per month in retirement", 50],
  ["realReturnBefore", "Return before retirement, after inflation (%)", 0.1],
  ["realReturnAfter", "Return in retirement, after inflation (%)", 0.1],
] as const;
type FieldKey = (typeof FIELDS)[number][0];
interface StreamFields { id: string; name: string; startAge: string; monthly: string }

/** An empty field is an error to fix, never a silent zero. */
function toNumber(raw: string): number {
  return raw.trim() === "" ? Number.NaN : Number(raw);
}

function toInputs(fields: ReadonlyMap<FieldKey, string>, streams: StreamFields[]): RetirementInputs {
  const read = (key: FieldKey) => toNumber(fields.get(key) ?? "");
  return {
    currentAge: read("currentAge"),
    retirementAge: read("retirementAge"),
    endAge: read("endAge"),
    currentSavings: read("currentSavings"),
    annualContribution: read("monthlyContribution") * 12,
    annualSpending: read("monthlySpending") * 12,
    realReturnBefore: read("realReturnBefore"),
    realReturnAfter: read("realReturnAfter"),
    streams: streams.map((stream) => ({
      id: stream.id,
      name: stream.name,
      startAge: toNumber(stream.startAge),
      annualAmount: toNumber(stream.monthly) * 12,
    })),
  };
}

function headline(result: RetirementProjection, input: RetirementInputs): string {
  if (result.depletionAge === null) {
    return `At these assumptions, your savings last through age ${input.endAge}.`;
  }
  return `At these assumptions, your savings stop covering your spending at age ${result.depletionAge}.`;
}

function Results({ input }: Readonly<{ input: RetirementInputs }>) {
  const result = projectRetirement(input);
  const gap = result.requiredAtRetirement - result.balanceAtRetirement;
  let monthlyGap = "No more needed";
  if (result.extraAnnualSavings === null) monthlyGap = "No working years left";
  else if (result.extraAnnualSavings > 0) monthlyGap = formatCurrency(result.extraAnnualSavings / 12);
  return (
    <div className="mt-6 space-y-5 border-t border-panel-border pt-5">
      <p className="text-base font-semibold">{headline(result, input)}</p>
      <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <dt className="text-muted">Savings at {input.retirementAge}</dt>
          <dd data-money className="mt-1 text-lg font-semibold tabular-nums">{formatCurrency(result.balanceAtRetirement)}</dd>
        </div>
        <div>
          <dt className="text-muted">Needed at {input.retirementAge}</dt>
          <dd data-money className="mt-1 text-lg font-semibold tabular-nums">{formatCurrency(result.requiredAtRetirement)}</dd>
          <dd data-money className="mt-0.5 text-xs text-muted">
            {formatCurrency(Math.abs(gap))} {gap > 0 ? "short" : "to spare"}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Extra to save per month</dt>
          <dd data-money className="mt-1 text-lg font-semibold tabular-nums">{monthlyGap}</dd>
        </div>
        <div>
          <dt className="text-muted">Earliest age that lasts</dt>
          <dd className="mt-1 text-lg font-semibold tabular-nums">{result.earliestRetirementAge ?? "None"}</dd>
        </div>
      </dl>
      <RetirementChart points={result.points} retirementAge={input.retirementAge} />
    </div>
  );
}

export default function RetirementPlanner({ age, currentSavings, monthlyContribution, monthlySpending }: Readonly<{
  /** From the profile birthday; null when it is not set. */
  age: number | null;
  currentSavings: number;
  monthlyContribution: number;
  monthlySpending: number;
}>) {
  const startAge = age ?? 35;
  const [fields, setFields] = useState<ReadonlyMap<FieldKey, string>>(() => new Map<FieldKey, string>(Object.entries({
    currentAge: String(startAge),
    retirementAge: String(Math.max(65, startAge)),
    endAge: String(Math.max(95, startAge)),
    currentSavings: String(Math.max(0, Math.round(currentSavings))),
    monthlyContribution: String(Math.max(0, Math.round(monthlyContribution))),
    monthlySpending: String(Math.max(0, Math.round(monthlySpending))),
    realReturnBefore: "4",
    realReturnAfter: "2.5",
  }) as [FieldKey, string][]));
  const [streams, setStreams] = useState<StreamFields[]>([]);
  const nextStream = useRef(1);
  const input = toInputs(fields, streams);
  const error = retirementInputError(input);
  const updateStream = (id: string, change: Partial<StreamFields>) => {
    setStreams((current) => current.map((stream) => stream.id === id ? { ...stream, ...change } : stream));
  };

  return (
    <Panel title="Retirement" eyebrow="Editable assumptions">
      <p className="mb-4 text-sm text-muted">
        Starts from your cash and investments, recent saving, and recent spending. All amounts are in today&apos;s money.
        {age === null && " Your age is a placeholder: add your birthday in Settings, or type it here."}
      </p>
      <div className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {FIELDS.map(([key, label, step]) => (
          <Field key={key} label={label} htmlFor={`retirement-${key}`}>
            <Input id={`retirement-${key}`} type="number" inputMode="decimal" step={step} value={fields.get(key) ?? ""}
              onChange={(event) => { setFields((current) => new Map(current).set(key, event.target.value)); }} />
          </Field>
        ))}
      </div>

      <h3 className="mt-6 text-sm font-semibold">Income in retirement</h3>
      <p className="mt-1 text-xs text-muted">Social Security, a pension, or rent. Income that starts before you retire counts only from retirement.</p>
      <ul className="mt-3 space-y-4">
        {streams.map((stream, index) => (
          <li key={stream.id} className="grid items-end gap-3 sm:grid-cols-[2fr_1fr_1fr_auto]">
            <Field label="Source" htmlFor={`stream-name-${stream.id}`}>
              <Input id={`stream-name-${stream.id}`} value={stream.name} maxLength={60}
                onChange={(event) => { updateStream(stream.id, { name: event.target.value }); }} />
            </Field>
            <Field label="From age" htmlFor={`stream-age-${stream.id}`}>
              <Input id={`stream-age-${stream.id}`} type="number" inputMode="numeric" value={stream.startAge}
                onChange={(event) => { updateStream(stream.id, { startAge: event.target.value }); }} />
            </Field>
            <Field label="Per month" htmlFor={`stream-amount-${stream.id}`}>
              <Input id={`stream-amount-${stream.id}`} type="number" inputMode="decimal" step={50} value={stream.monthly}
                onChange={(event) => { updateStream(stream.id, { monthly: event.target.value }); }} />
            </Field>
            <Button type="button" variant="ghost" aria-label={["Remove", stream.name || ["income", index + 1].join(" ")].join(" ")}
              onClick={() => { setStreams((current) => current.filter((item) => item.id !== stream.id)); }}>Remove</Button>
          </li>
        ))}
      </ul>
      <Button type="button" variant="secondary" className="mt-3" onClick={() => {
        const id = `income-${nextStream.current}`;
        nextStream.current += 1;
        setStreams((current) => [...current, { id, name: current.length === 0 ? "Social Security" : "", startAge: "67", monthly: "0" }]);
      }}>Add income</Button>

      {error ? <FormMessage message={error} className="mt-5" /> : <Results input={input} />}
      <p className="mt-4 text-xs text-muted">
        A projection from the assumptions above, with the same return every year. Real returns vary, and a poor run early in
        retirement can empty savings sooner. Taxes are not included.
      </p>
    </Panel>
  );
}
