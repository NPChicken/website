begin;
create table if not exists public.newsletter_drafts (
 id uuid primary key default gen_random_uuid(),
 name text not null check (char_length(name) between 1 and 150),
 subject text not null check (char_length(subject) <= 200),
 preheader text not null default '' check (char_length(preheader) <= 250),
 edition text not null default '' check (char_length(edition) <= 100),
 blocks jsonb not null default '[]'::jsonb check (jsonb_typeof(blocks) = 'array' and jsonb_array_length(blocks) <= 50 and octet_length(blocks::text) <= 200000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.newsletter_drafts enable row level security;
revoke all on public.newsletter_drafts from public, anon, authenticated;
grant select, insert, update, delete on public.newsletter_drafts to authenticated;
grant all on public.newsletter_drafts to service_role;
drop policy if exists active_staff_manage_newsletter_drafts on public.newsletter_drafts;
create policy active_staff_manage_newsletter_drafts on public.newsletter_drafts for all to authenticated
 using (exists (select 1 from public.staff_members s where s.user_id = (select auth.uid()) and s.active = true))
 with check (exists (select 1 from public.staff_members s where s.user_id = (select auth.uid()) and s.active = true));
create or replace function public.touch_newsletter_draft() returns trigger
 language plpgsql set search_path = '' as $$
begin
 new.updated_at := clock_timestamp();
 return new;
end;
$$;
drop trigger if exists touch_newsletter_draft on public.newsletter_drafts;
create trigger touch_newsletter_draft before update on public.newsletter_drafts for each row execute function public.touch_newsletter_draft();
commit;
