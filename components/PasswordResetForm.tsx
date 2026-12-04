"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import ButtonLink from "@/components/ui/ButtonLink";
import Field from "@/components/ui/Field";
import FormMessage from "@/components/ui/FormMessage";
import Input from "@/components/ui/Input";
import { MIN_PASSWORD_LENGTH, stringsEqualConstantTime } from "@/lib/password-reset";

export default function PasswordResetForm() {
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const nextValue = form.get("password");
    const confirmation = form.get("confirmation");
    if (
      typeof nextValue !== "string" ||
      typeof confirmation !== "string" ||
      !stringsEqualConstantTime(nextValue, confirmation)
    ) {
      setError("Passwords do not match.");
      return;
    }

    setError(null);
    setLoading(true);
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: nextValue, confirmation }),
      });
      if (response.ok) {
        setSuccess(true);
      } else {
        const data = await response.json().catch(() => null) as { error?: string } | null;
        setError(data?.error ?? "Could not update your password. Try again.");
      }
    } catch {
      setError("Could not update your password. Try again.");
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    return (
      <div className="space-y-4">
        <FormMessage type="status" message="Your password has been updated." />
        <ButtonLink href="/dashboard">Continue to dashboard</ButtonLink>
      </div>
    );
  }

  return (
    <form
      method="post"
      onSubmit={(event) => {
        void submit(event);
      }}
      className="space-y-4"
    >
      <Field label="New password" htmlFor="new-password" hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}>
        <Input id="new-password" name="password" type="password" autoComplete="new-password" required minLength={MIN_PASSWORD_LENGTH} disabled={loading} />
      </Field>
      <Field label="Confirm new password" htmlFor="confirm-password">
        <Input id="confirm-password" name="confirmation" type="password" autoComplete="new-password" required disabled={loading} />
      </Field>
      <FormMessage message={error} />
      <Button type="submit" disabled={loading} className="w-full">
        {loading ? "Saving…" : "Update password"}
      </Button>
    </form>
  );
}
