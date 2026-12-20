-- Add latest observed view count to existing staff-only post rows.
-- No fabricated zero, no new public grants/policies, no modification of orders.
begin;
alter table public.marketing_posts
  add column view_count bigint check (view_count >= 0),
  add column views_fetched_at timestamptz,
  add constraint marketing_posts_views_pair_check check (
    (view_count is null and views_fetched_at is null)
    or (view_count is not null and views_fetched_at is not null
        and source in ('instagram','tiktok'))
  );
commit;
