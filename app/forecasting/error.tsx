"use client";

import RouteErrorView from "@/components/shell/RouteErrorView";

export default function ForecastingError({
  error,
  retry,
}: Readonly<{
  error: Error & { digest?: string };
  retry: () => void;
}>) {
  return (
    <RouteErrorView
      context="Forecasting"
      eyebrow="Forecasting"
      title="Forecasting is temporarily unavailable"
      message="Your accounts and projection assumptions were not changed. Try loading this view again."
      error={error}
      retry={retry}
    />
  );
}
