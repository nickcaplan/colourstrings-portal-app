
revoke all on all tables in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;

create or replace function assert_rls_everywhere() returns void
language plpgsql security definer set search_path = public, pg_catalog as $$
declare bad text;
begin
  select string_agg(c.relname, ', ') into bad
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity;
  if bad is not null then raise exception 'Tables without row level security: %', bad; end if;
  select string_agg(c.relname, ', ') into bad
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p')
     and not exists (select 1 from pg_policy p where p.polrelid = c.oid);
  if bad is not null then raise exception 'Tables with row level security but no policy: %', bad; end if;
end $$;
revoke all on function assert_rls_everywhere() from public;

select assert_rls_everywhere();
