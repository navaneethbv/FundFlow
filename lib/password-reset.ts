export const PASSWORD_RESET_PATH = "/reset-password";
export const MIN_PASSWORD_LENGTH = 10;
export const INVALID_RECOVERY_LINK = "This password reset link is invalid or expired. Request a new link from the sign-in page and open it in the same browser.";

/** Constant-time string equality safe for both browser and server bundles. */
export function stringsEqualConstantTime(left: string, right: string): boolean {
  let diff = left.length ^ right.length;
  const maxLen = Math.max(left.length, right.length);
  for (let i = 0; i < maxLen; i += 1) {
    diff |= (left.codePointAt(i) ?? 0) ^ (right.codePointAt(i) ?? 0);
  }
  return diff === 0;
}
