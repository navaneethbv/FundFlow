"use client";

import RouteErrorView from "@/components/shell/RouteErrorView";

export default function DebtError({
  error,
  retry,
}: Readonly<{
  error: Error & { digest?: string };
  retry: () => void;
}>) {
  return (
    <RouteErrorView
      context="Debt"
      eyebrow="Debt Payoff"
      title="Debt payoff is temporarily unavailable"
      message="Your accounts and payoff plan were not changed. Try loading this view again."
      error={error}
      retry={retry}
    />
  );
}
