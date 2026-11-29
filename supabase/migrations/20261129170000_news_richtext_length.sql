-- Rich text uses compact HTML markup and inline image links.
-- Increase the existing news_articles.body character limit from 12000 to 60000.
-- Old plain-text articles are unchanged.
begin;
alter table public.news_articles drop constraint if exists news_articles_body_check;
alter table public.news_articles drop constraint if exists news_body_length;
alter table public.news_articles
    add constraint news_articles_body_check check (
        char_length(btrim(body)) between 1 and 60000
    );
commit;
