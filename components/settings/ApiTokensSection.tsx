"use client";

import { useState } from "react";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import Field from "@/components/ui/Field";
import FormMessage from "@/components/ui/FormMessage";
import Input from "@/components/ui/Input";
import Panel from "@/components/ui/Panel";

const SCOPE_OPTIONS = [
  { id: "export:rows", label: "Export rows (CSV / JSON / QIF)" },
  { id: "mcp:aggregates", label: "MCP aggregates (read-only)" },
  { id: "mcp:export-rows", label: "MCP export rows (read-only)" },
] as const;

interface TokenRow {
  id: string;
  name: string;
  created_at: string;
  expires_at: string;
  last_used_at: string | null;
  scopes?: string[] | null;
}

/**
 * Personal read-only API tokens (6.1): for your own scripts against
 * /api/export/*. The plaintext is shown exactly once at mint time.
 */
export default function ApiTokensSection({
  initialTokens,
}: Readonly<{
  initialTokens: TokenRow[];
}>) {
  const [tokens, setTokens] = useState(initialTokens);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [scopes, setScopes] = useState<string[]>(["export:rows"]);
  const [minted, setMinted] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [minting, setMinting] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function toggleScope(scopeId: string) {
    setScopes((current) =>
      current.includes(scopeId)
        ? current.filter((item) => item !== scopeId)
        : [...current, scopeId],
    );
  }

  async function mint(e: React.SyntheticEvent) {
    e.preventDefault();
    if (scopes.length === 0) {
      setError("Select at least one token scope.");
      return;
    }
    setError(null);
    setMinted(null);
    setCopied(false);
    setMinting(true);
    try {
      const response = await fetch("/api/tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), code, scopes }),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        setError(data?.error ?? "Could not create the token.");
        return;
      }
      const data = (await response.json()) as { token: string; row: TokenRow };
      setTokens((rows) => [...rows, { ...data.row, last_used_at: null }]);
      setMinted(data.token);
      setName("");
      setCode("");
    } finally {
      setMinting(false);
    }
  }

  async function revoke(id: string) {
    setError(null);
    setRevokingId(id);
    try {
      const response = await fetch("/api/tokens", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!response.ok) {
        setError("Could not revoke the token.");
        return;
      }
      setTokens((rows) => rows.filter((row) => row.id !== id));
    } finally {
      setRevokingId(null);
    }
  }

  async function copyMinted() {
    if (!minted || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(minted);
      setCopied(true);
    } catch {
      setError("Could not copy token to clipboard.");
    }
  }

  return (
    <Panel title="API tokens" eyebrow="Your data, your scripts">
      <p className="mb-4 text-sm text-muted">
        Read-only bearer tokens for the export endpoints. Example:{" "}
        <code className="text-xs">Authorization: Bearer fft_…</code> against{" "}
        <code className="text-xs">/api/export/csv</code> or{" "}
        <code className="text-xs">/api/export/json</code>. Same privacy
        contract as the downloads, never balances or account numbers.
      </p>

      {tokens.length > 0 && (
        <ul className="mb-4 space-y-2 text-sm">
          {tokens.map((token) => (
            <li key={token.id} className="flex items-center justify-between gap-3">
              <span className="min-w-0 truncate">
                <span className="font-medium">{token.name}</span>
                <span className="text-xs text-muted">
                  {" "}
                  · expires {token.expires_at.slice(0, 10)}
                  {token.last_used_at
                    ? ` · last used ${token.last_used_at.slice(0, 10)}`
                    : " · never used"}
                </span>
                {token.scopes && token.scopes.length > 0 && (
                  <span className="mt-1 flex flex-wrap gap-1">
                    {token.scopes.map((scope) => (
                      <Badge key={scope} tone="neutral">
                        {scope}
                      </Badge>
                    ))}
                  </span>
                )}
              </span>
              <Button
                onClick={() => void revoke(token.id)}
                variant="ghost"
                size="sm"
                loading={revokingId === token.id}
                disabled={revokingId !== null}
              >
                Revoke
              </Button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={mint} className="space-y-3">
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Token name" htmlFor="api-token-name">
            <Input
              id="api-token-name"
              placeholder="spreadsheet-sync"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </Field>
          <Field label="Authenticator code, or password if MFA is off" htmlFor="api-token-proof">
            <Input id="api-token-proof" type="password" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} required />
          </Field>
          <Button type="submit" size="md" loading={minting} disabled={minting}>
            Create token
          </Button>
        </div>
        <fieldset className="space-y-1.5">
          <legend className="text-xs font-medium text-muted">Scopes</legend>
          <div className="flex flex-wrap gap-3">
            {SCOPE_OPTIONS.map((option) => (
              <label key={option.id} className="inline-flex min-h-9 items-center gap-2 text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={scopes.includes(option.id)}
                  onChange={() => toggleScope(option.id)}
                  className="h-4 w-4"
                />
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>
      </form>

      {minted && (
        <div className="mt-3 rounded-field border border-panel-border bg-panel-2 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-muted">
              Copy this token now; it won&apos;t be shown again:
            </p>
            <Button type="button" variant="secondary" size="sm" onClick={() => void copyMinted()}>
              {copied ? "Copied" : "Copy token"}
            </Button>
          </div>
          <code className="mt-1 block break-all text-xs">{minted}</code>
        </div>
      )}
      <FormMessage message={error} className="mt-2" />
    </Panel>
  );
}
