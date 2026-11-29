-- Kalendarium: public upcoming events; only active SpinRoll staff may edit.
begin;
create table if not exists public.calendar_events (
    id uuid primary key default gen_random_uuid(),
    title text not null check (length(btrim(title)) between 1 and 150),
    start_date date not null,
    end_date date,
    event_time text check (event_time is null or length(event_time) <= 100),
    location text check (location is null or length(location) <= 200),
    description text check (description is null or length(description) <= 1500),
    event_url text check (event_url is null or
        (length(event_url) <= 1000 and event_url ~* '^https://[^[:space:]]+$')),
    created_by uuid references auth.users(id) on delete set null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint calendar_date_order check (end_date is null or end_date >= start_date)
);
create index if not exists calendar_events_order_idx
  on public.calendar_events(start_date, id);
alter table public.calendar_events enable row level security;
revoke all on public.calendar_events from public, anon, authenticated;
grant select on public.calendar_events to anon, authenticated;
grant insert, update, delete on public.calendar_events to authenticated;
grant all on public.calendar_events to service_role;

create policy calendar_public_read on public.calendar_events
for select to anon, authenticated using (true);

create policy calendar_staff_insert on public.calendar_events
for insert to authenticated
with check (exists (
    select 1 from public.staff_members sm
    where sm.user_id = (select auth.uid()) and sm.active = true
));

create policy calendar_staff_update on public.calendar_events
for update to authenticated
using (exists (
    select 1 from public.staff_members sm
    where sm.user_id = (select auth.uid()) and sm.active = true
))
with check (exists (
    select 1 from public.staff_members sm
    where sm.user_id = (select auth.uid()) and sm.active = true
));

create policy calendar_staff_delete on public.calendar_events
for delete to authenticated
using (exists (
    select 1 from public.staff_members sm
    where sm.user_id = (select auth.uid()) and sm.active = true
));

commit;
