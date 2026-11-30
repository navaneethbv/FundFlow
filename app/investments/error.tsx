"use client";

import RouteErrorView from "@/components/shell/RouteErrorView";

export default function InvestmentsError({
  error,
  retry,
}: Readonly<{
  error: Error & { digest?: string };
  retry: () => void;
}>) {
  return (
    <RouteErrorView
      context="Investments"
      eyebrow="Investments"
      title="Investments are temporarily unavailable"
      message="Your holdings and account data were not changed. Try loading this view again."
      error={error}
      retry={retry}
    />
  );
}
