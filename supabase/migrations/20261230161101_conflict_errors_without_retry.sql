-- PostgREST retries any transaction that fails with SQLSTATE 40001 and has no
-- retry limit. These functions raised 40001 for "this row changed, reload",
-- which fails the same way every time, so one stale save looped forever and
-- held a pooled connection after the caller had gone. PT409 is PostgREST's
-- code for an HTTP 409 response and is never retried.
--
-- Rewriting the stored definitions keeps every body, owner and grant as is.
do $$
declare
  target record;
  definition text;
begin
  for target in
    select p.oid
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prokind = 'f'
      and p.proname in (
        'save_reconciliation_atomic',
        'set_transaction_review_state_atomic',
        'reconcile_inferred_recurring',
        'record_balance_quality_review',
        'resolve_balance_quality_review',
        'apply_compound_rule_run',
        'save_manual_asset',
        'save_holding_constituent_weights',
        'save_portfolio_annotation'
      )
  loop
    definition := pg_get_functiondef(target.oid);
    definition := regexp_replace(definition, '(errcode\s*=\s*)''40001''', '\1''PT409''', 'gi');
    definition := regexp_replace(
      definition, 'raise\s+serialization_failure\s*;',
      'raise exception ''Record changed; reload before saving'' using errcode = ''PT409'';', 'gi');
    execute definition;
  end loop;

  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private')
      and (p.prosrc ~* 'errcode\s*=\s*''40001''' or p.prosrc ~* 'raise\s+serialization_failure')
  ) then
    raise exception 'A database function still raises the retried SQLSTATE 40001';
  end if;
end
$$;
