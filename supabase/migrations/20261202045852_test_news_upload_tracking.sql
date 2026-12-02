create table public.test_news_uploads (
  object_name text primary key check (object_name ~ '^posts/tracked-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$'),
  created_by uuid not null default auth.uid(),
  registered_at timestamptz not null default now(),
  first_published_at timestamptz
);

alter table public.test_news_uploads enable row level security;
revoke all on public.test_news_uploads from public, anon, authenticated;
grant insert (object_name), select (object_name, created_by) on public.test_news_uploads to authenticated;
create policy "Admins can register their test uploads" on public.test_news_uploads
for insert to authenticated with check (
  created_by = (select auth.uid()) and exists (
    select 1 from public.news_admins where user_id = (select auth.uid())
  )
);
create policy "Admins can verify their own registration" on public.test_news_uploads
for select to authenticated using (
  created_by = (select auth.uid()) and exists (
    select 1 from public.news_admins where user_id = (select auth.uid())
  )
);

create function test_media.mark_news_upload_published() returns trigger
language plpgsql security definer set search_path = '' as $trigger$
begin
  update public.test_news_uploads u set first_published_at = now()
  where u.first_published_at is null and u.object_name in (
    select match[1] from regexp_matches(to_jsonb(new)::text,
      '(posts/tracked-[0-9a-f-]{36}\.webp)', 'g') as match
  );
  return new;
end;
$trigger$;

revoke all on function test_media.mark_news_upload_published() from public, anon, authenticated;
create trigger track_test_news_photo_publication
after insert or update of images, content on public.news_posts
for each row execute function test_media.mark_news_upload_published();
