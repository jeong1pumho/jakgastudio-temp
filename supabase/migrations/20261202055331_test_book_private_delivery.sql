create or replace function test_media.book_assets(book public.recommended_books)
returns table (bucket_id text, object_name text)
language sql stable set search_path = '' as $body$
  with images(url) as (
    select url from jsonb_array_elements_text(coalesce(to_jsonb(book.images),'[]'::jsonb)) as url
  )
  select 'book-media', substring(url from '/book-media/(books/[0-9a-f-]{36}\.(?:jpg|png|webp))$')
    from images where url like 'https://qrbavxempotptnmflqoq.supabase.co/storage/v1/object/public/book-media/books/%'
  union
  select 'book-originals', substring(url from '/book-originals/([0-9a-f-]{36}\.jpg)$')
    from images where url like 'https://qrbavxempotptnmflqoq.supabase.co/storage/v1/object/authenticated/book-originals/%'
  union
  select 'book-originals', m.value->>'name'
    from jsonb_each(coalesce(book.photo_edits,'{}'::jsonb)) m
    where exists (select from images i where i.url=m.key)
      and m.value->>'name' ~ '^[0-9a-f-]{36}\.(jpg|png|webp)$';
$body$;
