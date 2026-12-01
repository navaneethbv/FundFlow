import { safeReturnPath } from "@/lib/return-path";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { hasRecentPasswordRecovery } from "@/lib/password-recovery-session";
import { PASSWORD_RESET_PATH } from "@/lib/password-reset";
import { logError } from "@/lib/log";

/** Handles the email-confirmation / OAuth code exchange. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = safeReturnPath(searchParams.get("next"));
  const isReset = next === PASSWORD_RESET_PATH;

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=${isReset ? "reset_link_invalid" : "missing_code"}`);
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    // A used/expired link would otherwise bounce to /login with no explanation.
    logError("auth.callback", error);
    return NextResponse.redirect(`${origin}/login?error=${isReset ? "reset_link_invalid" : "confirmation_failed"}`);
  }

  // Links issued before the reset page existed pointed to Security settings.
  if (next === "/settings?section=security" && await hasRecentPasswordRecovery(supabase)) {
    return NextResponse.redirect(new URL(PASSWORD_RESET_PATH, origin));
  }
  return NextResponse.redirect(new URL(next, origin));
}
