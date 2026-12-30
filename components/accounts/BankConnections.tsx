import RemoveAccountButton from "@/components/accounts/RemoveAccountButton";
import ReconnectBankButton from "@/components/settings/ReconnectBankButton";
import Panel from "@/components/ui/Panel";
import type { PlaidItemRow } from "@/lib/types";

type BankConnection = Pick<PlaidItemRow, "id" | "institution_name" | "status" | "new_accounts_available">;

const STATUS_LABELS: Record<BankConnection["status"], string> = {
  active: "Connected",
  disconnected: "Disconnected",
  error: "Lost connection. Data may be stale.",
};

export default function BankConnections({ items }: Readonly<{ items: BankConnection[] }>) {
  if (!items.length) return null;

  const attention = items.filter(item => item.status !== "active" || item.new_accounts_available).length;
  return (
    <details className="rounded-card bg-panel shadow-card">
      <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-2 px-5 py-2 text-sm font-semibold focus-visible:outline-2">
        Bank connections ({items.length})
        {attention > 0 && <span className="text-warning">{attention} need attention</span>}
        <span className="ml-auto text-muted">Manage ▾</span>
      </summary>
      <Panel id="bank-connections" className="scroll-mt-24">
      <ul className="divide-y divide-panel-border">
        {items.map((item) => {
          const name = item.institution_name ?? "Bank";
          return (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div className="min-w-0">
                <p className="break-words text-sm font-medium">{name}</p>
                <p className={item.status === "error" ? "text-xs text-warning" : "text-xs text-muted"}>
                  {STATUS_LABELS[item.status]}
                </p>
              </div>
              <div className="flex flex-wrap items-start gap-2">
                {item.status === "error" && <ReconnectBankButton itemId={item.id} />}
                {item.status === "active" && item.new_accounts_available && (
                  <ReconnectBankButton itemId={item.id} label="Review new accounts" />
                )}
                <RemoveAccountButton source="plaid" id={item.id} name={name} />
              </div>
            </li>
          );
        })}
      </ul>
      </Panel>
    </details>
  );
}
