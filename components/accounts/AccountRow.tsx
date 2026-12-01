import AreaSparkline from "@/components/charts/AreaSparkline";
import { InstitutionAvatar } from "@/components/ui/Avatar";
import { formatCurrency, gainLossColor, inflowMarker, titleCase } from "@/lib/format";
import type { AccountsPageRow } from "@/lib/accounts-page";
import RemoveAccountButton from "@/components/accounts/RemoveAccountButton";
import OwnerDot from "@/components/household/OwnerDot";
import { isFeatureEnabled } from "@/lib/feature-flags";

function formatChange(row: AccountsPageRow): string | null {
  if (!row.monthChange) return null;
  const amount = row.monthChange.amount;
  const amountLabel = `${inflowMarker(amount)}${formatCurrency(amount, row.currency)}`;
  if (row.monthChange.pct === null) return amountLabel;
  return `${amountLabel} (${row.monthChange.pct >= 0 ? "+" : ""}${
    row.monthChange.pct
  }%)`;
}

export default function AccountRow({
  row,
  viewerId,
}: Readonly<{ row: AccountsPageRow; viewerId?: string }>) {
  const change = formatChange(row);
  return (
    <li className="grid gap-3 border-t border-panel-border px-4 py-4 first:border-t-0 sm:grid-cols-[minmax(0,1.3fr)_7rem_7rem_minmax(8rem,0.8fr)] sm:items-center">
      <div className="flex min-w-0 items-center gap-3">
        <InstitutionAvatar
          name={row.institution ?? row.name}
          logoBase64={row.institutionLogo}
          size={32}
          className="shrink-0"
        />
        <div className="min-w-0">
          <p className="flex min-w-0 items-center gap-1.5 truncate text-base font-medium">
            {isFeatureEnabled("ownerAttributionDots") && <OwnerDot ownerId={row.ownerUserId} viewerId={viewerId} />}
            <span className="truncate">{row.name}</span>
          </p>
          {row.historyLabels?.map(label => <p key={label} className="mt-1 text-xs text-muted">{label}</p>)}
          <p className="mt-1 text-xs text-muted">
            {titleCase(row.subtype ?? row.type) || "Manual account"}
          </p>
        </div>
      </div>
      {/* `role="img"` is what makes the label real: `aria-label` is prohibited
          on a bare div (role `generic`) and assistive tech drops it, so these
          two charts were shipping with no text alternative at all. Matches the
          idiom already used in SummaryPanel and NetWorthHero. */}
      <div
        className={row.spark.length < 2 ? "hidden min-h-11 sm:block" : "min-h-11"}
        role="img"
        aria-label={`${row.name} 30-day trend`}
      >
        <AreaSparkline values={row.spark} />
      </div>
      {/* The page loads only the selected range, so at the default 30 days
          the "full history" series is the same 30 points and drew the same
          curve twice. It earns its column only when it covers more. */}
      {row.sparkLong.length > row.spark.length ? (
        <div className="min-h-11" role="img" aria-label={`${row.name} full-history trend`}>
          <AreaSparkline values={row.sparkLong} />
        </div>
      ) : (
        <div aria-hidden className="hidden min-h-11 sm:block" />
      )}
      <div className="text-left sm:text-right">
        <p data-money className="metric-value text-base">
          {row.balance === null
            ? "Unavailable"
            : formatCurrency(row.balance, row.currency)}
        </p>
        <p
          className={
            row.stale
              ? "mt-1 text-xs font-medium text-warning"
              : "mt-1 text-xs text-muted"
          }
        >
          {row.stale ? `Stale, updated ${row.updatedAgo}` : row.updatedAgo}
        </p>
        <p className="mt-1 text-xs tabular-nums">
          {change ? (
            <span data-money style={{ color: gainLossColor(row.monthChange!.amount) }}>
              {change}
            </span>
          ) : (
            "Not enough history"
          )}
        </p>
        {row.source === "manual" && row.ownerUserId === viewerId && (
          <RemoveAccountButton source="manual" id={row.id} name={row.name} />
        )}
      </div>
    </li>
  );
}
