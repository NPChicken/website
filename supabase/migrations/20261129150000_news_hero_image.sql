-- Separate cover image for the full news article. The existing image_path
-- stays the thumbnail image used in the news feed, preserving old entries.
begin;
alter table public.news_articles
    add column if not exists hero_image_path text;
alter table public.news_articles
    drop constraint if exists news_hero_image_path_valid;
alter table public.news_articles
    add constraint news_hero_image_path_valid check (
        hero_image_path is null or
        (char_length(hero_image_path) <= 400 and
         hero_image_path !~ '\.\.' and hero_image_path !~ '^/')
    );
commit;
