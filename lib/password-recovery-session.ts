import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

const RECOVERY_WINDOW_SECONDS = 30 * 60;

export async function hasRecentPasswordRecovery(
  supabase: SupabaseClient,
  userId?: string,
): Promise<boolean> {
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims || (userId && claims.sub !== userId)) return false;

  const now = Math.floor(Date.now() / 1000);
  return Array.isArray(claims.amr) && claims.amr.some((entry) => {
    if (typeof entry !== "object" || entry?.method !== "recovery") return false;
    const age = now - entry.timestamp;
    return age >= 0 && age < RECOVERY_WINDOW_SECONDS;
  });
}
