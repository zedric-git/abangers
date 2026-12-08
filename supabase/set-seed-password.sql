-- Abangers — sets the seed accounts' password (#319)
--
-- WHY: supabase/seed.sql used to give every seed account a password that
-- was written in the file, and this repo is public. Now the seed never
-- sets a password (a new seed account gets a random one nobody knows),
-- and this file sets the real one, SEED_PASSWORD, which is never in the
-- repo: CI gets it from the shared-db environment's secrets.
--
-- WHO RUNS IT: CI, never by hand (.github/workflows/ci.yml).
--   - The database job, on every PR: right after `supabase start`, with a
--     random password it makes up for that run, so PRs need no secret.
--   - The apply-database job, on the shared project after every database
--     merge into dev (and from "Run workflow" with "apply" ticked): after
--     seed.sql, with the SEED_PASSWORD secret.
--   To change the password: update the SEED_PASSWORD secret, run the CI
--   workflow on dev with "apply" ticked, then send the new one to the team.
--
-- HOW: psql only (it uses psql's \getenv, \if and \gset, which
-- `supabase db query` doesn't understand):
--   SEED_PASSWORD=... psql "<database url>" -v ON_ERROR_STOP=1 -f supabase/set-seed-password.sql
-- It reads the password from the environment rather than the command
-- line, so it doesn't show up in the list of running processes, and it
-- never prints it. It refuses a password shorter than 16 characters, and
-- stops if any of the six seed accounts is missing (run seed.sql first).
--
-- SAFE TO RE-RUN: it only sets the six seed accounts' password again.

\set ON_ERROR_STOP on

-- The password, from the SEED_PASSWORD environment variable. If it isn't
-- set, use an empty one, so the length check below says what's wrong.
\getenv seed_password SEED_PASSWORD
\if :{?seed_password}
\else
  \set seed_password ''
\endif

begin;

-- A DO block can't read psql variables, so hand the password over as a
-- setting that only lasts until this transaction ends. `\gset` keeps
-- psql from printing it.
select set_config('abangers.seed_password', :'seed_password', true) as ignored \gset

do $$
declare
  new_password text := current_setting('abangers.seed_password');
  accounts_updated integer;
begin
  if length(new_password) < 16 then
    raise exception 'SEED_PASSWORD must be set and at least 16 characters long (it has %).',
      length(new_password);
  end if;

  update auth.users
  set encrypted_password = extensions.crypt(new_password, extensions.gen_salt('bf')),
      updated_at = now()
  where email in (
    'landlord1@abangers.test',
    'landlord2@abangers.test',
    'landlord3@abangers.test',
    'renter1@abangers.test',
    'renter2@abangers.test',
    'admin@abangers.test'
  );

  get diagnostics accounts_updated = row_count;
  if accounts_updated <> 6 then
    raise exception 'Found % of the 6 seed accounts: run supabase/seed.sql first.',
      accounts_updated;
  end if;
end $$;

commit;
