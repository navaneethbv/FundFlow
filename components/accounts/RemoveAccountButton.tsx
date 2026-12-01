"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import FormMessage from "@/components/ui/FormMessage";

export default function RemoveAccountButton({
  id,
  name,
  source,
}: Readonly<{ id: string; name: string; source: "manual" | "plaid" }>) {
  const router = useRouter();
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const linked = source === "plaid";
  const label = linked ? "Remove connection" : "Remove account";
  const fallback = linked ? "Could not remove the bank connection." : "Could not remove the account.";

  async function remove() {
    const details = linked
      ? "All accounts, transactions, and statements from this connection will be deleted."
      : "This account and its associated history will be deleted.";
    if (!globalThis.confirm(`Remove ${name}? ${details} This cannot be undone.`)) return;

    setRemoving(true);
    setError(null);
    try {
      const response = await fetch(linked ? "/api/plaid/disconnect" : "/api/manual-accounts", {
        method: linked ? "POST" : "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(linked ? { item_id: id } : { id }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null) as { error?: string } | null;
        throw new Error(body?.error ?? fallback);
      }
      router.refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : fallback);
      setRemoving(false);
    }
  }

  return (
    <div>
      <Button
        variant="ghost"
        size="sm"
        loading={removing}
        aria-label={`${label}: ${name}`}
        onClick={() => {
          void remove();
        }}
      >
        {removing ? "Removing…" : label}
      </Button>
      <FormMessage message={error} />
    </div>
  );
}
