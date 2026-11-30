"use client";

import RouteErrorView from "@/components/shell/RouteErrorView";

export default function AdviceError({
  error,
  retry,
}: Readonly<{
  error: Error & { digest?: string };
  retry: () => void;
}>) {
  return (
    <RouteErrorView
      context="Advice"
      eyebrow="Advice"
      title="Advice is temporarily unavailable"
      message="Your saved progress and priorities were not changed. Try loading this view again."
      error={error}
      retry={retry}
    />
  );
}
