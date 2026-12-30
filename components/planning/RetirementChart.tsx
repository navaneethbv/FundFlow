import ScrollableRegion from "@/components/ui/ScrollableRegion";
import { areaPath, compactCurrency, linePath, niceTicks } from "@/lib/chart-utils";
import { formatCurrency } from "@/lib/format";
import type { RetirementPoint } from "@/lib/retirement";

const W = 640;
const H = 240;
const PAD = { top: 26, right: 18, bottom: 28, left: 56 };

export default function RetirementChart({ points, retirementAge }: Readonly<{
  points: RetirementPoint[];
  retirementAge: number;
}>) {
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last || points.length < 2) return null;
  const ticks = niceTicks(Math.max(1, ...points.map((point) => point.balance)));
  const top = ticks.at(-1) ?? 1;
  const plotWidth = W - PAD.left - PAD.right;
  const baseline = H - PAD.bottom;
  const xFor = (age: number) => PAD.left + ((age - first.age) / (last.age - first.age)) * plotWidth;
  const yFor = (value: number) => baseline - (value / top) * (baseline - PAD.top);
  const line = points.map((point) => ({ x: xFor(point.age), y: yFor(point.balance) }));
  const retireX = xFor(retirementAge);
  const labelOnLeft = retireX > W / 2;

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full max-w-[760px]" role="img"
        aria-label={`Projected savings from age ${first.age} to ${last.age}, retiring at ${retirementAge}`}>
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={PAD.left} x2={W - PAD.right} y1={yFor(tick)} y2={yFor(tick)}
              stroke={tick === 0 ? "var(--viz-axis)" : "var(--viz-grid)"} strokeWidth={1} />
            <text x={PAD.left - 7} y={yFor(tick) + 4} textAnchor="end" fontSize={10} fill="var(--viz-muted)" className="money">
              {compactCurrency(tick)}
            </text>
          </g>
        ))}
        <line x1={retireX} x2={retireX} y1={PAD.top - 8} y2={baseline} stroke="var(--viz-axis)" strokeDasharray="4 4" />
        <text x={retireX + (labelOnLeft ? -6 : 6)} y={PAD.top - 10} textAnchor={labelOnLeft ? "end" : "start"}
          fontSize={11} fontWeight={600} fill="var(--viz-ink)">
          Retire at {retirementAge}
        </text>
        <path d={areaPath(line, baseline)} fill="var(--viz-1)" opacity={0.1} />
        <path d={linePath(line)} fill="none" stroke="var(--viz-1)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
        <text x={PAD.left} y={H - 8} fontSize={10} fill="var(--viz-muted)">Age {first.age}</text>
        <text x={W - PAD.right} y={H - 8} textAnchor="end" fontSize={10} fill="var(--viz-muted)">Age {last.age}</text>
      </svg>
      <details className="mt-2">
        <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold focus-visible:outline-2">View yearly balances</summary>
        <ScrollableRegion label="Yearly balances" className="max-h-80 overflow-auto">
          <table className="w-full max-w-sm text-xs">
            <caption className="sr-only">Projected savings at each birthday</caption>
            <thead>
              <tr className="text-left text-muted">
                <th scope="col" className="py-1 pr-3 font-medium">Age</th>
                <th scope="col" className="py-1 text-right font-medium">Savings</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {points.map((point) => (
                <tr key={point.age} className="border-t border-panel-border">
                  <td className="py-1 pr-3">{point.age}</td>
                  <td data-money className="py-1 text-right">{formatCurrency(point.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollableRegion>
      </details>
    </div>
  );
}
