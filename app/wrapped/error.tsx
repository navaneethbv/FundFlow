"use client";

import RouteErrorView from "@/components/shell/RouteErrorView";

export default function WrappedError({
  error,
  retry,
}: Readonly<{
  error: Error & { digest?: string };
  retry: () => void;
}>) {
  return (
    <RouteErrorView
      context="Year in Money"
      eyebrow="Year in Money"
      title="Year in Money is temporarily unavailable"
      message="Your financial data was not changed. Try loading this view again."
      error={error}
      retry={retry}
    />
  );
}
