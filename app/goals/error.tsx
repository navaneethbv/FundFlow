"use client";

import RouteErrorView from "@/components/shell/RouteErrorView";

export default function GoalsError({
  error,
  retry,
}: Readonly<{
  error: Error & { digest?: string };
  retry: () => void;
}>) {
  return (
    <RouteErrorView
      context="Goals"
      eyebrow="Goals"
      title="Goals are temporarily unavailable"
      message="Your goals and progress were not changed. Try loading this view again."
      error={error}
      retry={retry}
    />
  );
}
