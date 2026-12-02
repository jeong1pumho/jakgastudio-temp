create table test_media.book_removals (
  object_id uuid primary key,
  bucket_id text not null check (bucket_id in ('book-media', 'book-originals')),
  object_name text not null,
  object_updated_at timestamptz not null,
  eligible_after timestamptz not null
);

alter table test_media.book_removals enable row level security;
revoke all on test_media.book_removals from public, anon, authenticated;

create function test_media.book_assets(book public.recommended_books)
returns table (bucket_id text, object_name text)
language sql stable set search_path = '' as $body$
  select 'book-media', substring(url from '/book-media/(books/[0-9a-f-]{36}\.(?:jpg|png|webp))$')
    from jsonb_array_elements_text(coalesce(to_jsonb(book.images), '[]'::jsonb)) as url
    where url like 'https://qrbavxempotptnmflqoq.supabase.co/storage/v1/object/public/book-media/books/%'
  union
  select 'book-originals', m.value->>'name'
    from jsonb_each(coalesce(book.photo_edits, '{}'::jsonb)) m
    where m.key like 'https://qrbavxempotptnmflqoq.supabase.co/storage/v1/object/public/book-media/books/%'
      and m.value->>'name' ~ '^[0-9a-f-]{36}\.(jpg|png|webp)$';
$body$;

create function test_media.queue_removed_book_assets() returns trigger
language plpgsql security definer set search_path = '' as $body$
declare current_book public.recommended_books;
begin
  if tg_op = 'UPDATE' then current_book := new; end if;
  insert into test_media.book_removals as queued
    (object_id, bucket_id, object_name, object_updated_at, eligible_after)
  select o.id, o.bucket_id, o.name, coalesce(o.updated_at, o.created_at), now() + interval '48 hours'
  from (
    select * from test_media.book_assets(old)
    except
    select * from test_media.book_assets(current_book)
  ) removed
  join storage.objects o on o.bucket_id = removed.bucket_id and o.name = removed.object_name
  on conflict (object_id) do update set bucket_id = excluded.bucket_id,
    object_name = excluded.object_name, object_updated_at = excluded.object_updated_at,
    eligible_after = greatest(queued.eligible_after, excluded.eligible_after);
  return null;
end;
$body$;

revoke all on function test_media.book_assets(public.recommended_books),
  test_media.queue_removed_book_assets() from public, anon, authenticated;

create trigger queue_removed_test_book_assets
after update of images,photo_edits or delete on public.recommended_books
for each row execute function test_media.queue_removed_book_assets();
