-- SpinRoll UF – news articles, optional image uploads and staff publishing.
-- Kör i Supabase SQL Editor en gång, efter migreringen för staff_members.
begin;
create table if not exists public.news_articles (
    id uuid primary key default gen_random_uuid(),
    title text not null check (char_length(btrim(title)) between 1 and 160),
    summary text not null check (char_length(btrim(summary)) between 1 and 450),
    body text not null check (char_length(btrim(body)) between 1 and 12000),
    image_path text check (image_path is null or (
        char_length(image_path) <= 400 and image_path !~ '\.\.' and image_path !~ '^/'
    )),
    published boolean not null default false,
    published_at timestamptz,
    created_by uuid references auth.users(id) on delete set null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint news_published_date check (not published or published_at is not null)
);
create index if not exists news_articles_publish_idx
    on public.news_articles (published, published_at desc);
alter table public.news_articles enable row level security;
revoke all on public.news_articles from public, anon, authenticated;
grant select on public.news_articles to anon, authenticated;
grant insert, update, delete on public.news_articles to authenticated;
grant all on public.news_articles to service_role;

-- Public visitors can only see published articles.
create policy news_public_read on public.news_articles
for select to anon,authenticated
using (
    (published = true and published_at <= now())
    or exists (select 1 from public.staff_members sm
               where sm.user_id = (select auth.uid()) and sm.active = true)
);
create policy news_staff_insert on public.news_articles
for insert to authenticated
with check (exists (select 1 from public.staff_members sm
                   where sm.user_id = (select auth.uid()) and sm.active = true));
create policy news_staff_update on public.news_articles
for update to authenticated
using (exists (select 1 from public.staff_members sm
              where sm.user_id = (select auth.uid()) and sm.active = true))
with check (exists (select 1 from public.staff_members sm
                   where sm.user_id = (select auth.uid()) and sm.active = true));
create policy news_staff_delete on public.news_articles
for delete to authenticated
using (exists (select 1 from public.staff_members sm
              where sm.user_id = (select auth.uid()) and sm.active = true));

-- Public image URLs, but uploading/deleting images requires active staff.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('news-images','news-images',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
    public=true,
    file_size_limit=5242880,
    allowed_mime_types=array['image/jpeg','image/png','image/webp'];

create policy news_images_staff_insert on storage.objects
for insert to authenticated
with check (bucket_id='news-images' and exists (
    select 1 from public.staff_members sm where sm.user_id=(select auth.uid()) and sm.active=true
));
create policy news_images_staff_delete on storage.objects
for delete to authenticated
using (bucket_id='news-images' and exists (
    select 1 from public.staff_members sm where sm.user_id=(select auth.uid()) and sm.active=true
));
commit;
