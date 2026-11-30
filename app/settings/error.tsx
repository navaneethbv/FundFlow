"use client";

import RouteErrorView from "@/components/shell/RouteErrorView";

export default function SettingsError({
  error,
  retry,
}: Readonly<{
  error: Error & { digest?: string };
  retry: () => void;
}>) {
  return (
    <RouteErrorView
      context="Settings"
      eyebrow="Settings"
      title="Settings are temporarily unavailable"
      message="Your preferences and account settings were not changed. Try loading this view again."
      error={error}
      retry={retry}
    />
  );
}
