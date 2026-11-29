-- Fix public news read permissions. The previous policy checked
-- staff_members for anonymous visitors, which can trigger a permission
-- error when the public news feed requests published articles.
-- Keep drafts private and all writes restricted to active staff.
begin;

drop policy if exists news_public_read on public.news_articles;
drop policy if exists news_articles_public_read on public.news_articles;
drop policy if exists news_articles_staff_read on public.news_articles;

create policy news_articles_public_read on public.news_articles
for select to anon, authenticated
using (published = true and published_at <= now());

create policy news_articles_staff_read on public.news_articles
for select to authenticated
using (exists (
    select 1 from public.staff_members sm
    where sm.user_id = (select auth.uid()) and sm.active = true
));

commit;
