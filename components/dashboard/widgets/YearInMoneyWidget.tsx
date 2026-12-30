import ButtonLink from "@/components/ui/ButtonLink";
import Panel from "@/components/ui/Panel";

const topics = ["Income", "Spending", "Savings", "Categories", "Merchants"];

export default function YearInMoneyWidget({ today }: Readonly<{ today: string }>) {
  const year = today.slice(0, 4);
  return (
    <Panel className="space-y-3">
      <h2 className="card-title flex flex-wrap items-baseline gap-x-2">
        Your Year in Money
        <span className="text-sm font-normal text-muted">Here’s what happened in {year}</span>
      </h2>
      <div aria-hidden="true" className="flex min-h-[216px] flex-col items-center justify-center overflow-hidden rounded-2xl recap-art p-3 text-white">
        <span className="text-sm font-medium text-white/90">Year in Money</span>
        <span className="text-[56px] font-semibold leading-tight tracking-tight">{year}</span>
        <div className="mt-3 flex max-w-sm flex-wrap justify-center gap-2">
          {topics.map(topic => (
            <span key={topic} className="rounded-full bg-white/15 px-3 py-2 text-sm shadow-md odd:-rotate-3 even:rotate-3">
              {topic}
            </span>
          ))}
        </div>
      </div>
      <ButtonLink href={`/wrapped?year=${year}`} prefetch={false} variant="primary" className="pointer-fine:min-h-10 w-full">
        See your year
      </ButtonLink>
    </Panel>
  );
}
