"use client";

import { useState } from "react";
import { formatCurrency } from "@/lib/format";
import Button from "@/components/ui/Button";
import Panel from "@/components/ui/Panel";

interface ScanResult {
  merchant: string;
  amount: number;
  date: string;
  lineItems: string[];
  matchedTransactionId: string | null;
}

/**
 * Receipt scanning (Bucket 2): the photo goes to the AI provider (that's
 * why it sits behind the AI consent), gets extracted, and — when a ledger
 * match is found — you choose whether to attach the line items as a note
 * via the existing annotate endpoint. The image is stored only on explicit save.
 */
export default function ReceiptScanSection({ enabled }: Readonly<{ enabled: boolean }>) {
  const [result, setResult] = useState<ScanResult | null>(null);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [pickedName, setPickedName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  async function scan(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus(null);
    setResult(null);
    const input = e.currentTarget.elements.namedItem("file") as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    setSourceFile(file);
    setBusy(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const response = await fetch("/api/ai/receipt", { method: "POST", body: form });
      const data = (await response.json().catch(() => null)) as
        | (ScanResult & { error?: string })
        | null;
      if (!response.ok || !data || data.error) {
        setStatus(data?.error ?? "Could not read the receipt.");
        return;
      }
      setResult(data);
    } catch {
      setStatus("Could not read the receipt. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function attach() {
    if (!result?.matchedTransactionId) return;
    setStatus(null);
    const note = `Receipt: ${result.merchant} ${formatCurrency(result.amount)} on ${result.date}. Items: ${result.lineItems.join("; ")}`.slice(0, 500);
    setBusy(true);
    try {
      const response = await fetch("/api/transactions/annotate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transaction_id: result.matchedTransactionId,
          note,
          tags: ["receipt"],
        }),
      });
      setStatus(response.ok ? "Attached to the matching transaction." : "Could not attach the note.");
    } catch {
      setStatus("Could not attach the note. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function saveToInbox() {
    if (!result || !sourceFile) return;
    setStatus(null);
    const form = new FormData();
    form.set("file", sourceFile);
    form.set("merchant", result.merchant);
    form.set("purchaseDate", result.date);
    form.set("total", String(result.amount));
    setBusy(true);
    try {
      const response = await fetch("/api/receipts", { method: "POST", body: form });
      const payload = await response.json().catch(() => null) as { error?: string } | null;
      setStatus(
        response.ok
          ? "Saved to the receipt inbox."
          : payload?.error ?? "Could not save the receipt.",
      );
    } catch {
      setStatus("Could not save the receipt. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title="Scan a receipt" eyebrow="Photo to ledger">
      <p className="mb-4 text-sm text-muted">
        Upload a receipt photo; the AI extracts merchant, total, and line
        items and finds the matching transaction. The image is processed by
        the AI provider and is stored only when you explicitly save it.
      </p>
      {!enabled && (
        <p className="mb-3 text-xs text-warning">
          Enable AI insights in{" "}
          <a href="/settings?section=integrations#ai-consent" className="underline font-semibold">
            Integrations
          </a>{" "}
          to use this.
        </p>
      )}
      <form onSubmit={scan} className="flex flex-wrap items-center gap-2">
        <label
          htmlFor="receipt-scan-file"
          className="inline-flex min-h-11 cursor-pointer items-center rounded-field border border-panel-border bg-panel px-3 text-sm font-semibold text-accent hover:bg-panel-2 focus-within:outline-2"
        >
          {pickedName ? "Change photo" : "Choose a receipt photo"}
          <input
            id="receipt-scan-file"
            type="file"
            name="file"
            accept="image/*"
            required
            disabled={!enabled || busy}
            className="sr-only"
            onChange={(event) => setPickedName(event.target.files?.[0]?.name ?? null)}
          />
        </label>
        {pickedName && (
          <span className="max-w-[16rem] truncate text-sm text-muted">{pickedName}</span>
        )}
        <Button type="submit" size="md" disabled={!enabled || busy}>
          {busy ? "Reading…" : "Scan"}
        </Button>
      </form>

      {result && (
        <div className="mt-3 rounded-field border border-panel-border bg-panel-2 p-3 text-sm">
          <p data-money className="font-semibold">
            {result.merchant} — {formatCurrency(result.amount)} on {result.date}
          </p>
          {result.lineItems.length > 0 && (
            <p className="mt-1 text-xs text-muted">{result.lineItems.join(" · ")}</p>
          )}
          <p className="mt-2 text-xs">
            <Button onClick={() => void saveToInbox()} variant="secondary" size="sm" disabled={busy}>
              Save to receipt inbox
            </Button>
            {result.matchedTransactionId ? (
              <Button onClick={attach} variant="ghost" size="sm" disabled={busy}>
                Attach to matching transaction
              </Button>
            ) : (
              <span className="text-muted">No matching ledger transaction found.</span>
            )}
          </p>
        </div>
      )}
      {status && <output className="mt-2 block text-sm text-muted">{status}</output>}
    </Panel>
  );
}
