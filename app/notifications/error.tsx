"use client";

import RouteErrorView from "@/components/shell/RouteErrorView";

export default function NotificationsError({
  error,
  retry,
}: Readonly<{
  error: Error & { digest?: string };
  retry: () => void;
}>) {
  return (
    <RouteErrorView
      context="Notifications"
      eyebrow="Notifications"
      title="Notifications are temporarily unavailable"
      message="Your alerts and preferences were not changed. Try loading this view again."
      error={error}
      retry={retry}
    />
  );
}
