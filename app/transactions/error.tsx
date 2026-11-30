"use client";

import RouteErrorView from "@/components/shell/RouteErrorView";

export default function TransactionsError({
  error,
  retry,
}: Readonly<{
  error: Error & { digest?: string };
  retry: () => void;
}>) {
  return (
    <RouteErrorView
      context="Transactions"
      eyebrow="Transactions"
      title="Transactions are temporarily unavailable"
      message="Your ledger and financial data were not changed. Try loading this view again."
      error={error}
      retry={retry}
    />
  );
}
