-- The app talks to Postgres directly as the table owner. On Supabase, the auto-generated REST/GraphQL API
-- (roles anon and authenticated) must not reach these tables: answer keys and password hashes live here.
-- Row level security with no policies denies those roles; the owner is not affected.

do $$
declare t text;
begin
  foreach t in array array['users', 'exams', 'case_studies', 'questions', 'attempts', 'integrity_events', 'payments', 'schema_migrations'] loop
    execute format('alter table %I enable row level security', t);
  end loop;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on all tables in schema public from anon, authenticated';
    execute 'revoke all on all sequences in schema public from anon, authenticated';
    execute 'alter default privileges in schema public revoke all on tables from anon, authenticated';
    execute 'alter default privileges in schema public revoke all on sequences from anon, authenticated';
  end if;
end $$;
