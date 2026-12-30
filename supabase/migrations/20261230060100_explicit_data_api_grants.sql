-- Newer Supabase projects no longer grant the Data API roles access to new
-- tables, and most earlier migrations relied on that grant. Without this, a
-- fresh project applies every migration and then fails each query with
-- "permission denied". Projects that had the automatic grants already hold
-- everything below, so this changes nothing for them.
--
-- Row access is still decided by RLS. Signed-out users (anon) get nothing.
-- A later migration that adds a table must grant access to it explicitly.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Extension-owned functions are skipped: this role cannot grant on them.
do $$
declare
  target regprocedure;
begin
  for target in
    select p.oid::regprocedure
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and not exists (
        select 1 from pg_depend d
        where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e'
      )
  loop
    execute format('grant execute on function %s to service_role', target);
  end loop;
end
$$;

grant delete, insert, select, update on
  public.account_statements,
  public.accounts,
  public.advice_progress,
  public.ai_insights,
  public.ai_settings,
  public.alert_preferences,
  public.audit_logs,
  public.budget_periods,
  public.budget_templates,
  public.budgets,
  public.calendar_tokens,
  public.cancelled_subscriptions,
  public.category_overrides,
  public.credit_card_bills,
  public.data_exports,
  public.goal_accounts,
  public.goal_progress_events,
  public.goals,
  public.holding_snapshots,
  public.holdings,
  public.household_invites,
  public.household_members,
  public.households,
  public.import_source_account_mappings,
  public.investment_transactions,
  public.life_events,
  public.linked_refunds,
  public.linked_transfers,
  public.manual_accounts,
  public.manual_recurring_items,
  public.merchant_aliases,
  public.milestones,
  public.net_worth_snapshots,
  public.notifications,
  public.payday_settings,
  public.plaid_category_mappings,
  public.plaid_items,
  public.plaid_link_tokens,
  public.private_loan_payments,
  public.private_loans,
  public.profiles,
  public.push_subscriptions,
  public.rate_limit_counters,
  public.recurring_price_changes,
  public.rule_changes,
  public.rule_runs,
  public.saved_reports,
  public.saved_views,
  public.scheduled_transactions,
  public.securities,
  public.shared_expenses,
  public.sync_jobs,
  public.transaction_collections,
  public.transaction_review_decisions,
  public.transaction_splits,
  public.transactions,
  public.user_session_records,
  public.user_tags,
  public.weekly_report_deliveries,
  public.weekly_review_streaks
to authenticated;

grant delete, select on
  public.api_tokens,
  public.merchant_rules,
  public.transaction_annotations
to authenticated;

grant select on
  public.account_balance_snapshots,
  public.account_reconciliations,
  public.account_tax_treatments,
  public.balance_quality_reviews,
  public.budget_moves,
  public.holding_basis_annotations,
  public.holding_constituent_weights,
  public.import_profiles,
  public.import_review_batches,
  public.import_review_rows,
  public.linked_duplicates,
  public.manual_account_balances,
  public.manual_account_values,
  public.manual_assets,
  public.property_mortgages,
  public.receipts,
  public.recurring_stream_transactions,
  public.recurring_streams,
  public.sinking_funds,
  public.transaction_review_ledger,
  public.transaction_review_states
to authenticated;
