import Link from "next/link";
import { MerchantAvatar } from "@/components/ui/Avatar";
import { merchantLogoDataUri } from "@/lib/merchant-logos";
import { formatCurrency, roundsToZero } from "@/lib/format";
import { formatDate } from "@/lib/format-date";
import { cn } from "@/lib/cn";
import type { ReactNode } from "react";

function amountPrefix(amount: number): string {
  if (roundsToZero(amount)) return "";
  if (amount > 0) return "+";
  return "";
}

/**
 * One row in a chronological money list — the shared shape behind Recent
 * Transactions and (as later phases adopt it) the transactions page's
 * ledger, report transactions, recurring items, and holdings.
 *
 * `amount` is already in display sign convention: positive is an inflow
 * (rendered with a leading "+", var(--viz-pos)); negative is an outflow
 * (unsigned, neutral text). Callers own converting from whatever raw sign
 * convention their data source uses (Plaid: positive = out) before
 * passing it in.
 */
export default function RegisterRow({
  index,
  merchant,
  meta,
  date,
  amount,
  currency = "USD",
  trailing,
  logoUrl,
  href,
}: Readonly<{
  index: number;
  merchant: string;
  meta?: ReactNode;
  date: string;
  amount: number;
  currency?: string;
  trailing?: ReactNode;
  /** Explicit avatar image; defaults to the curated merchant-logo lookup. */
  logoUrl?: string | null;
  /** Optional destination URL; wraps the row in an accessible link. */
  href?: string;
}>) {
  const inflow = amount > 0 && !roundsToZero(amount);
  const content = (
    <>
      <MerchantAvatar
        name={merchant}
        logoUrl={logoUrl ?? merchantLogoDataUri(merchant)}
        size={36}
        className="shrink-0"
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base font-normal">{merchant}</span>
        {meta && (
          <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted">{meta}</span>
        )}
      </span>
      <span className="text-right">
        <span
          data-money
          className="block text-base font-normal"
          style={
            inflow ? { color: "var(--viz-pos)" } : undefined
          }
        >
          {amountPrefix(amount)}
          {formatCurrency(Math.abs(amount), currency)}
        </span>
        <span className="block text-xs text-muted tabular-nums">{formatDate(date)}</span>
      </span>
      {trailing}
    </>
  );

  if (href) {
    return (
      <li className={cn("rounded-field", index % 2 === 1 && "bg-panel-2")}>
        <Link
          href={href}
          className="flex items-center gap-3 rounded-field p-2 transition-colors duration-150 hover:bg-panel-hover focus-visible:outline-2"
        >
          {content}
        </Link>
      </li>
    );
  }

  return (
    <li
      className={cn(
        "flex items-center gap-3 rounded-field p-2 transition-colors duration-150",
        index % 2 === 1 && "bg-panel-2",
      )}
    >
      {content}
    </li>
  );
}
