"use client";

import RouteErrorView from "@/components/shell/RouteErrorView";

export default function DashboardError({
  error,
  retry,
}: Readonly<{
  error: Error & { digest?: string };
  retry: () => void;
}>) {
  return (
    <RouteErrorView
      context="Dashboard"
      eyebrow="Dashboard"
      title="Dashboard is temporarily unavailable"
      message="Your accounts and financial data were not changed. Try loading this view again."
      error={error}
      retry={retry}
    />
  );
}
