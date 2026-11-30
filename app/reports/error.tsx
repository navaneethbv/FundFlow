"use client";

import RouteErrorView from "@/components/shell/RouteErrorView";

export default function ReportsError({
  error,
  retry,
}: Readonly<{
  error: Error & { digest?: string };
  retry: () => void;
}>) {
  return (
    <RouteErrorView
      context="Reports"
      eyebrow="Reports"
      title="Reports are temporarily unavailable"
      message="Your saved reports and financial data were not changed. Try loading this view again."
      error={error}
      retry={retry}
    />
  );
}
