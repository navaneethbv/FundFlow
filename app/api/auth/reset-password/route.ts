import { NextResponse, type NextRequest } from "next/server";
import { withUser } from "@/lib/authed-route";
import { badRequest } from "@/lib/http";
import { hasRecentPasswordRecovery } from "@/lib/password-recovery-session";
import { INVALID_RECOVERY_LINK, MIN_PASSWORD_LENGTH } from "@/lib/password-reset";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(request: NextRequest) {
  return withUser("auth.reset-password", async ({ supabase, user }) => {
    if (!(await hasRecentPasswordRecovery(supabase, user.id))) {
      return NextResponse.json({ error: INVALID_RECOVERY_LINK }, { status: 403 });
    }

    const body = await request.json().catch(() => null) as {
      password?: unknown;
      confirmation?: unknown;
    } | null;
    const password = body?.password;
    if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
      return badRequest(`Use at least ${MIN_PASSWORD_LENGTH} characters for your new password.`);
    }
    if (password !== body?.confirmation) {
      return badRequest("Passwords do not match.");
    }

    if (!(await checkRateLimit(`reset-password:${user.id}`, 10, 60, { failClosed: true }))) {
      return NextResponse.json({ error: "Too many attempts. Try again in a minute." }, { status: 429 });
    }

    const { error } = await supabase.auth.updateUser({ password });
    if (error?.code === "same_password") {
      return badRequest("Choose a password different from your current password.");
    }
    if (error?.code === "weak_password") {
      return badRequest("Choose a stronger password and try again.");
    }
    if (error) {
      return NextResponse.json({ error: "Could not update your password. Try again." }, { status: 502 });
    }
    return NextResponse.json({ ok: true });
  });
}
