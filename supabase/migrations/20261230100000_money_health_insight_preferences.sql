-- Additive user-authored preferences; existing MFA/revocation policies apply.
alter table public.alert_preferences
  add column bank_fees boolean not null default false,
  add column bill_not_covered boolean not null default false,
  add column fixed_commitments_ratio boolean not null default false,
  add column net_worth_milestone boolean not null default false;
