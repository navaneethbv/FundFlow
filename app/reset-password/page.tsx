import PasswordResetForm from "@/components/PasswordResetForm";
import AuthShell from "@/components/shell/AuthShell";
import ButtonLink from "@/components/ui/ButtonLink";
import { hasRecentPasswordRecovery } from "@/lib/password-recovery-session";
import { INVALID_RECOVERY_LINK } from "@/lib/password-reset";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Reset password",
};

export default async function ResetPasswordPage() {
  const supabase = await createClient();
  const canReset = await hasRecentPasswordRecovery(supabase);

  return (
    <AuthShell title="Reset your password">
      {canReset ? <PasswordResetForm /> : (
        <div className="space-y-4">
          <p className="text-sm text-muted">{INVALID_RECOVERY_LINK}</p>
          <ButtonLink href="/dashboard">Back to dashboard</ButtonLink>
        </div>
      )}
    </AuthShell>
  );
}
