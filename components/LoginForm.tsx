"use client";

import { INVALID_RECOVERY_LINK, PASSWORD_RESET_PATH } from "@/lib/password-reset";
import { safeReturnPath } from "@/lib/return-path";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { needsMfaStepUp } from "@/lib/mfa";
import { getPasskeyAvailability, passkeyErrorMessage } from "@/lib/passkeys";
import GoogleSignInButton from "@/components/GoogleSignInButton";
import Button from "@/components/ui/Button";
import Field from "@/components/ui/Field";
import FormMessage from "@/components/ui/FormMessage";
import Input from "@/components/ui/Input";
import { ShieldCheck } from "@/components/ui/icons";

// Errors forwarded by /auth/callback (e.g. an expired email-confirmation link).
const CALLBACK_ERRORS: Record<string, string> = {
  reset_link_invalid: INVALID_RECOVERY_LINK,
  confirmation_failed:
    "That confirmation link is invalid or expired. Try signing in, or sign up again to get a new link.",
  missing_code:
    "The confirmation link was incomplete. Please use the link from your email.",
};

export default function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnPath = safeReturnPath(searchParams.get("next"));
  const [supabase] = useState(createClient);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mfaRequired, setMfaRequired] = useState(false);
  const [forgotMode, setForgotMode] = useState(searchParams.get("error") === "reset_link_invalid");
  const [resetStatus, setResetStatus] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(
    CALLBACK_ERRORS[searchParams.get("error") ?? ""] ?? null,
  );
  const [loading, setLoading] = useState(false);
  const [passkeyLoading, setPasskeyLoading] = useState(false);
  const [passkeyAvailability, setPasskeyAvailability] = useState({
    available: false,
    reason: null as string | null,
  });
  const digitRefs = useRef<HTMLInputElement[]>([]);

  // A user who abandoned the TOTP step (or was redirected here by the proxy
  // with an aal1 session) should resume at the code prompt, not the password
  // form. Same async-check-then-set pattern as MfaSection's factor load.
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setPasskeyAvailability(
        getPasskeyAvailability(window.location.hostname, window.isSecureContext, {
          browserSupported:
            "credentials" in navigator && window.PublicKeyCredential !== undefined,
        }),
      );
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (active && data && needsMfaStepUp(data.currentLevel, data.nextLevel)) {
        setMfaRequired(true);
      }
    })().catch(() => {
      // Pre-detection only; sign-in re-checks the level and the proxy enforces it.
    });
    return () => {
      active = false;
    };
  }, [supabase]);

  async function completeIfMfaRequired(): Promise<boolean> {
    // Returns true if login is fully complete, false if a TOTP code is needed.
    const { data, error: aalError } =
      await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aalError) throw aalError;
    if (data.nextLevel === "aal2" && data.nextLevel !== data.currentLevel) {
      setMfaRequired(true);
      return false;
    }
    return true;
  }

  async function handlePasswordSubmit(e: React.SyntheticEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (signInError) throw signInError;

      const done = await completeIfMfaRequired();
      if (done) {
        router.push(returnPath);
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed");
    } finally {
      setLoading(false);
    }
  }

  async function handlePasskeySignIn() {
    if (!passkeyAvailability.available) return;
    setError(null);
    setPasskeyLoading(true);
    try {
      const { error: signInError } = await supabase.auth.signInWithPasskey();
      if (signInError) throw signInError;
      const done = await completeIfMfaRequired();
      if (done) {
        router.push(returnPath);
        router.refresh();
      }
    } catch (err) {
      setError(passkeyErrorMessage(err));
    } finally {
      setPasskeyLoading(false);
    }
  }

  async function handleMfaSubmit(e: React.SyntheticEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { data: factors } = await supabase.auth.mfa.listFactors();
      const totp = factors?.totp?.find((factor) => factor.status === "verified");
      if (!totp) throw new Error("No TOTP factor found");

      const challenge = await supabase.auth.mfa.challenge({ factorId: totp.id });
      if (challenge.error) throw challenge.error;

      const verify = await supabase.auth.mfa.verify({
        factorId: totp.id,
        challengeId: challenge.data.id,
        code,
      });
      if (verify.error) throw verify.error;

      router.push(returnPath);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setLoading(false);
    }
  }

  function handleDigitChange(index: number, value: string) {
    const digit = value.replace(/\D/g, "").slice(-1);
    const next = code.padEnd(6, " ").split("");
    next[index] = digit || " ";
    const joined = next.join("").replace(/\s/g, "").slice(0, 6);
    setCode(joined);
    if (digit && index < 5) digitRefs.current[index + 1]?.focus();
  }

  function handleDigitKeyDown(index: number, event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Backspace" && !code[index] && index > 0) {
      digitRefs.current[index - 1]?.focus();
    } else if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();
      digitRefs.current[index - 1]?.focus();
    } else if (event.key === "ArrowRight" && index < 5) {
      event.preventDefault();
      digitRefs.current[index + 1]?.focus();
    }
  }

  async function handleMfaCancel() {
    setLoading(true);
    setError(null);
    try {
      await supabase.auth.signOut();
      setCode("");
      setMfaRequired(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign out");
    } finally {
      setLoading(false);
    }
  }

  function handleDigitPaste(event: React.ClipboardEvent<HTMLInputElement>) {
    event.preventDefault();
    const pasted = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    setCode(pasted);
    digitRefs.current[Math.min(pasted.length, 5)]?.focus();
  }

  async function handlePasswordReset(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const targetEmail = email.trim();
    if (!targetEmail) return;
    setError(null);
    setResetStatus(null);
    setLoading(true);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(targetEmail, {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(PASSWORD_RESET_PATH)}`,
      });
      if (resetError) throw resetError;
      setResetStatus("If an account exists for that email, a password reset link has been sent.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send password reset email.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {forgotMode && !mfaRequired && (
        <form onSubmit={handlePasswordReset} className="space-y-4">
          <p className="text-sm text-muted">
            Enter your account email and we&apos;ll send a link to reset your password.
          </p>
          <Field label="Email" htmlFor="reset-email">
            <Input
              id="reset-email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Button type="submit" loading={loading} size="lg">
            {loading ? "Sending..." : "Send reset link"}
          </Button>
          {resetStatus && (
            <output className="block text-sm text-success">{resetStatus}</output>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setForgotMode(false);
              setResetStatus(null);
              setError(null);
            }}
          >
            Back to sign in
          </Button>
        </form>
      )}

      {!forgotMode && !mfaRequired && (
        <form onSubmit={handlePasswordSubmit} className="space-y-4">
          <Field label="Email" htmlFor="login-email">
            <Input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field label="Password" htmlFor="login-password">
            <Input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setForgotMode(true);
                setError(null);
                setResetStatus(null);
              }}
              className="min-h-9 rounded-field px-1 text-xs font-medium text-accent hover:underline focus-visible:outline-2"
            >
              Forgot password?
            </button>
          </div>
          <Button type="submit" loading={loading} size="lg" disabled={passkeyLoading}>
            {loading ? "Signing in..." : "Sign in"}
          </Button>
          <div className="flex items-center gap-3 text-xs uppercase tracking-[0.18em] text-muted">
            <span className="h-px flex-1 bg-panel-border" />
            <span>or</span>
            <span className="h-px flex-1 bg-panel-border" />
          </div>
          <Button
            type="button"
            variant="secondary"
            size="lg"
            loading={passkeyLoading}
            disabled={loading || !passkeyAvailability.available}
            onClick={handlePasskeySignIn}
          >
            {passkeyLoading ? "Waiting for passkey..." : "Use a passkey"}
          </Button>
          {!passkeyAvailability.available && passkeyAvailability.reason && (
            <p className="text-xs text-muted">{passkeyAvailability.reason}</p>
          )}
        </form>
      )}

      {mfaRequired && (
        <form onSubmit={handleMfaSubmit} className="space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-accent-soft text-accent">
            <ShieldCheck aria-hidden className="h-6 w-6" />
          </div>
          <p className="text-center text-sm text-muted">
            Enter the 6-digit code from your authenticator app.
          </p>
          <div className="flex justify-center gap-2">
            {Array.from({ length: 6 }).map((_, index) => (
              <input
                key={index}
                ref={(element) => {
                  if (element) digitRefs.current[index] = element;
                }}
                aria-label={`Digit ${index + 1}`}
                autoComplete={index === 0 ? "one-time-code" : "off"}
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={1}
                required
                value={code[index] ?? ""}
                onChange={(e) => handleDigitChange(index, e.target.value)}
                onKeyDown={(e) => handleDigitKeyDown(index, e)}
                onPaste={handleDigitPaste}
                className="h-11 w-11 rounded-field border border-panel-border bg-panel-2 text-center text-lg font-medium text-foreground focus:border-accent focus-visible:outline-2 focus-visible:outline-accent"
              />
            ))}
          </div>
          <Button type="submit" loading={loading} size="lg" disabled={loading || code.length !== 6}>
            {loading ? "Verifying..." : "Verify"}
          </Button>
          <Button type="button" variant="ghost" size="sm" disabled={loading} onClick={() => void handleMfaCancel()}>
            Use another account
          </Button>
        </form>
      )}

      {error && <FormMessage message={error} className="text-sm" />}

      {!mfaRequired && <GoogleSignInButton returnPath={returnPath} showDivider={false} />}

      <p className="text-sm text-muted">
        No account?{" "}
        <Link href="/signup" className="font-semibold text-accent hover:underline">
          Sign up
        </Link>
      </p>
    </div>
  );
}
