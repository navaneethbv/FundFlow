import "server-only";
import { isIP } from "node:net";
import type { NextRequest } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { logError } from "@/lib/log";

/** Sensitive actions we record in audit_logs. */
export type AuditAction =
  | "portfolio_annotation_saved"
  | "portfolio_lookthrough_saved"
  | "rule_effect_cleared"
  | "compound_rule_saved"
  | "insight_acknowledged"
  | "insight_restored"
  | "insight_preferences_updated"
  | "login"
  | "logout"
  | "signup"
  | "password_reset"
  | "mfa_enroll"
  | "mfa_unenroll"
  | "mfa_verify"
  | "passkey_register"
  | "passkey_rename"
  | "passkey_delete"
  | "session_revoked"
  | "plaid_connect"
  | "plaid_token_exchange"
  | "plaid_link_token_created"
  | "plaid_disconnect"
  | "plaid_reconnect"
  | "plaid_repair"
  | "data_refresh"
  | "data_export"
  | "data_import"
  | "import_undone"
  | "weekly_review_completed"
  | "private_loan_created"
  | "private_loan_payment_recorded"
  | "import_preflight"
  | "account_delete"
  | "calendar_token_created"
  | "calendar_token_revoked"
  | "calendar_feed_read"
  | "data_backup"
  | "account_delete_failed"
  | "household_invite_sent"
  | "household_invite_accepted"
  | "household_report_aggregate_read"
  | "mcp_aggregate_read"
  | "mcp_export_read"
  | "apr_updated"
  | "api_token_created"
  | "api_token_revoked"
  | "receipt_scanned"
  | "receipt_uploaded"
  | "receipt_attached"
  | "receipt_ignored"
  | "receipt_restored"
  | "receipt_deleted"
  | "statement_uploaded"
  | "statement_deleted"
  | "ai_insights_generated"
  | "ai_question"
  | "ai_consent_updated"
  | "household_share_changed"
  | "manual_account_created"
  | "manual_account_updated"
  | "manual_account_deleted"
  | "budget_updated"
  | "budget_proposals_created"
  | "budget_copied"
  | "scheduled_transaction_created"
  | "scheduled_transaction_updated"
  | "scheduled_transaction_cancelled"
  | "budget_template_created"
  | "budget_template_deleted"
  | "budget_template_applied"
  | "payday_settings_updated"
  | "budget_money_moved"
  | "collection_budget_updated"
  | "balance_quality_reviewed"
  | "account_reconciled"
  | "transaction_reviewed"
  | "transaction_review_reopened"
  | "data_restore"
  | "data_restore_dry_run"
  | "data_restore_failed"
  | "budget_config_imported"
  | "goal_config_imported"
  | "demo_data_loaded"
  | "demo_data_cleared"
  | "recurring_stream_reviewed"
  | "recurring_stream_dismissed"
  | "recurring_stream_restored"
  | "recurring_stream_amount_corrected"
  | "recurring_price_change_recorded"
  | "card_value_terms_updated"
  | "plaid_category_mappings_updated"
  | "bayes_categorization_applied"
  | "merchant_alias_saved"
  | "manual_recurring_item_created"
  | "manual_recurring_item_updated"
  | "manual_recurring_item_deleted"
  | "saved_report_created"
  | "saved_report_updated"
  | "saved_report_deleted"
  | "goal_allocation_set"
  | "goal_allocation_removed"
  | "goal_contribution_recorded"
  | "goal_contribution_removed"
  | "goal_transaction_linked"
  | "manual_holding_created"
  | "manual_holding_deleted"
  | "advice_task_toggled"
  | "advice_priorities_updated"
  | "advice_profile_updated"
  | "manual_transaction_created"
  | "manual_transaction_deleted"
  | "sinking_fund_created"
  | "sinking_fund_updated"
  | "sinking_fund_deleted"
  | "duplicate_confirmed"
  | "duplicate_dismissed"
  | "duplicate_undone"
  | "tag_renamed"
  | "tag_merged"
  | "tag_deleted"
  | "transaction_override_created"
  | "transaction_override_updated"
  | "transaction_override_deleted"
  | "life_event_created"
  | "life_event_updated"
  | "life_event_deleted"
  | "profile_updated"
  | "avatar_updated"
  | "display_prefs_updated"
  | "rules_batch_applied"
  | "bulk_tag_applied"
  | "transaction_bulk_edit"
  | "transaction_annotation_undone"
  | "transaction_override_undone"
  | "transfer_confirmed"
  | "transfer_dismissed"
  | "refund_confirmed"
  | "refund_dismissed";

interface AuditParams {
  userId: string | null;
  action: AuditAction;
  metadata?: Record<string, unknown>;
  ip?: string | null;
}

/**
 * Best-effort audit write. Uses the service client (audit_logs has no client
 * insert policy). Metadata must NOT contain tokens or PII. Never throws: a
 * failed audit write must not break the user action.
 */
export async function writeAudit({
  userId,
  action,
  metadata = {},
  ip = null,
}: AuditParams): Promise<void> {
  try {
    const supabase = createServiceClient();
    const { error } = (await supabase.from("audit_logs").insert({
      user_id: userId,
      action,
      metadata,
      ip,
    })) ?? {};
    if (error) logError("audit.write", error);
  } catch (error) {
    logError("audit.write", error);
  }
}

/**
 * Extract a best-effort client IP from platform-trusted headers only.
 * `x-forwarded-for` is client-controllable (an attacker can send their own
 * value, which proxies append to rather than replace), so it is ignored to
 * keep audit_logs forensically sound. On Vercel the edge sets both
 * `x-real-ip` and `x-vercel-forwarded-for` and strips client-set copies.
 */
export function getClientIp(request: Pick<NextRequest, "headers">): string | null {
  const trustedHeader = process.env.TRUSTED_IP_HEADER;
  if (trustedHeader && /^[a-z0-9-]+$/i.test(trustedHeader)) {
    const address = request.headers.get(trustedHeader)?.trim();
    return address && isIP(address) ? address : null;
  }
  const realIp = request.headers.get("x-real-ip");
  if (realIp) return realIp;
  const vercelForwarded = request.headers.get("x-vercel-forwarded-for");
  if (vercelForwarded) return vercelForwarded.split(",")[0]!.trim();
  return null;
}
