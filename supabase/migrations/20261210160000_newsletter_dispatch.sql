begin;
create table if not exists public.newsletter_dispatches (
 id uuid primary key default gen_random_uuid(),
 draft_id uuid not null,
 draft_revision timestamptz not null,
 actor_id uuid not null,
 subject text not null,
 kind text not null check (kind in ('test','campaign')),
 status text not null default 'pending' check (status in ('pending','accepted','review')),
 campaign_id bigint,
 created_at timestamptz not null default now()
);
create unique index if not exists newsletter_dispatch_once on public.newsletter_dispatches(draft_id,draft_revision) where kind='campaign';
alter table public.newsletter_dispatches enable row level security;
revoke all on public.newsletter_dispatches from public, anon, authenticated;
grant select on public.newsletter_dispatches to authenticated;
grant all on public.newsletter_dispatches to service_role;
drop policy if exists newsletter_dispatch_staff_read on public.newsletter_dispatches;
create policy newsletter_dispatch_staff_read on public.newsletter_dispatches for select to authenticated using (exists(select 1 from public.staff_members s where s.user_id=(select auth.uid()) and s.active));
commit;
