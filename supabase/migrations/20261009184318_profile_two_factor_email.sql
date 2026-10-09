-- Opt-in email-code 2FA: when on, a sign-in with the right password still
-- isn't enough on its own -- the client also has to verify a one-time code
-- emailed to the account before it's treated as fully signed in.
alter table public.profiles
  add column if not exists two_factor_enabled boolean not null default false;
