"use client";

import RouteErrorView from "@/components/shell/RouteErrorView";

export default function AccountsError({
  error,
  retry,
}: Readonly<{
  error: Error & { digest?: string };
  retry: () => void;
}>) {
  return (
    <RouteErrorView
      context="Accounts"
      eyebrow="Accounts"
      title="Accounts are temporarily unavailable"
      message="Your accounts and balances were not changed. Try loading this view again."
      error={error}
      retry={retry}
    />
  );
}
