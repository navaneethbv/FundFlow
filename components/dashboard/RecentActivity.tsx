import CategoryChip from "@/components/ui/CategoryChip";
import RegisterRow from "@/components/ui/RegisterRow";
import { ChevronRight } from "@/components/ui/icons";
import { titleCase } from "@/lib/format";
import OwnerDot from "@/components/household/OwnerDot";
import { isFeatureEnabled } from "@/lib/feature-flags";

export type RecentTransaction = {
  id: string;
  date: string;
  amount: number;
  iso_currency_code: string | null;
  merchant_name: string | null;
  name: string | null;
  pfc_primary: string | null;
  account_id: string;
  user_id?: string | null;
};

export default function RecentActivity({
  transactions,
  accountNames,
  viewerId,
}: Readonly<{
  transactions: RecentTransaction[];
  accountNames: Map<string, string>;
  viewerId?: string;
}>) {
  if (transactions.length === 0) {
    return <p className="py-4 text-sm text-muted">No recent activity yet.</p>;
  }

  return (
    <ul className="divide-y divide-panel-border">
      {transactions.map((transaction, index) => {
        const merchant = transaction.merchant_name ?? transaction.name ?? "Unknown";
        return (
          <RegisterRow
            key={transaction.id}
            index={index}
            merchant={merchant}
            href={`/transactions?q=${encodeURIComponent(merchant)}`}
            date={transaction.date}
            amount={-transaction.amount}
            currency={transaction.iso_currency_code ?? "USD"}
            meta={
              <>
                {transaction.pfc_primary ? (
                  <CategoryChip label={titleCase(transaction.pfc_primary)} />
                ) : (
                  <span>Uncategorized</span>
                )}
                {isFeatureEnabled("ownerAttributionDots") && <OwnerDot ownerId={transaction.user_id} viewerId={viewerId} />}
                <span className="truncate">
                  · {accountNames.get(transaction.account_id) ?? "Account"}
                </span>
              </>
            }
            trailing={<ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-muted" />}
          />
        );
      })}
    </ul>
  );
}
