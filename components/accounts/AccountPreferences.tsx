"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Button from "@/components/ui/Button";
import {
  persistAccountPreferences,
  type AccountsPagePreferences,
} from "@/lib/account-preferences";

export type { AccountsPagePreferences } from "@/lib/account-preferences";

export default function AccountPreferences({
  accounts,
  initialPrefs,
}: Readonly<{
  accounts: Array<{ id: string; name: string }>;
  initialPrefs: AccountsPagePreferences;
}>) {
  const router = useRouter();
  const supabase = createClient();
  const initialOrder = useMemo(() => {
    const knownIds = new Set(accounts.map((account) => account.id));
    const ordered = (initialPrefs.order ?? []).filter((id) => knownIds.has(id));
    for (const account of accounts) {
      if (!ordered.includes(account.id)) ordered.push(account.id);
    }
    return ordered;
  }, [accounts, initialPrefs.order]);
  const [prefs, setPrefs] = useState<AccountsPagePreferences>({
    hiddenIds: initialPrefs.hiddenIds ?? [],
    order: initialOrder,
  });
  const [status, setStatus] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const orderedAccounts = useMemo(() => {
    const byId = new Map(accounts.map((account) => [account.id, account]));
    const ids = prefs.order?.length ? prefs.order : accounts.map((a) => a.id);
    const result: Array<{ id: string; name: string }> = [];
    for (const id of ids) {
      const match = byId.get(id);
      if (match) {
        result.push(match);
        byId.delete(id);
      }
    }
    for (const remaining of byId.values()) result.push(remaining);
    return result;
  }, [accounts, prefs.order]);

  function move(id: string, delta: -1 | 1) {
    setPrefs((current) => {
      const order = orderedAccounts.map((account) => account.id);
      const index = order.indexOf(id);
      const next = index + delta;
      if (index < 0 || next < 0 || next >= order.length) return current;
      [order[index], order[next]] = [order[next]!, order[index]!];
      return { ...current, order };
    });
  }

  function toggleHidden(id: string) {
    setPrefs((current) => {
      const hidden = new Set(current.hiddenIds ?? []);
      if (hidden.has(id)) hidden.delete(id);
      else hidden.add(id);
      return { ...current, hiddenIds: [...hidden] };
    });
  }

  async function save() {
    setSaving(true);
    setStatus(null);
    setErrorMessage(null);
    try {
      await persistAccountPreferences(supabase, prefs);
      setStatus("Account preferences saved.");
      router.refresh();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not save account preferences.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <details className="rounded-card bg-panel shadow-card">
      <summary className="min-h-14 cursor-pointer px-4 py-4 text-sm font-medium focus-visible:outline-2">
        Account visibility and order
      </summary>
      <div className="space-y-2 border-t border-panel-border p-4">
        {orderedAccounts.map((account, index) => {
          const hidden = prefs.hiddenIds?.includes(account.id) ?? false;
          return (
            <div
              key={account.id}
              className="flex flex-col gap-2 rounded-field bg-panel-2 p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <span className="text-sm font-medium">{account.name}</span>
              <span className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={index === 0}
                  aria-label={`Move ${account.name} up`}
                  onClick={() => move(account.id, -1)}
                >
                  Up
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={index === orderedAccounts.length - 1}
                  aria-label={`Move ${account.name} down`}
                  onClick={() => move(account.id, 1)}
                >
                  Down
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => toggleHidden(account.id)}
                >
                  {hidden ? "Show" : "Hide"}
                </Button>
              </span>
            </div>
          );
        })}
        <Button onClick={save} loading={saving}>Save preferences</Button>
        {status && <output className="block text-sm text-muted">{status}</output>}
        {errorMessage && <p role="alert" className="text-sm text-danger">{errorMessage}</p>}
      </div>
    </details>
  );
}
