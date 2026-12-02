insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('cms-media-private','cms-media-private',false,52428800,array['image/jpeg','image/png','image/webp','image/avif']);

create policy "Test admins upload managed CMS photos" on storage.objects for insert to authenticated with check (
  bucket_id='cms-media-private'
  and name ~ '^(news|space|kv)-[a-f0-9-]{36}\.(jpg|png|webp|avif)$'
  and exists(select from public.news_admins where user_id=(select auth.uid()))
);
create policy "Test admins read managed CMS photos" on storage.objects for select to authenticated using (
  bucket_id='cms-media-private' and exists(select from public.news_admins where user_id=(select auth.uid()))
);

alter table test_media.book_removals drop constraint cms_cleanup_bucket,drop constraint public_cms_cleanup_requires_backup,
  add constraint cms_cleanup_bucket check (bucket_id in
    ('book-media','book-originals','news-media','space-media','key-visual','key-visual-originals','cms-media-private')),
  add constraint public_cms_cleanup_requires_backup
    check (bucket_id in ('book-originals','key-visual-originals','cms-media-private') or verified_at is null
      or (backup_path is not null and backup_sha256 is not null));

create or replace function test_media.cms_assets(cms text, document jsonb)
returns table(bucket_id text,object_name text)
language sql stable set search_path = '' as $body$
  select matched[1], matched[2]
  from regexp_matches(document::text,
    'https://qrbavxempotptnmflqoq\.supabase\.co/storage/v1/object/public/(news-media|space-media|key-visual)/((?:posts/|photos/)?[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp|avif))', 'g') as matched
  where (cms='news_posts' and matched[1]='news-media' and matched[2] like 'posts/%')
     or (cms='space_gallery' and matched[1]='space-media' and matched[2] like 'photos/%')
     or (cms='key_visual' and matched[1]='key-visual' and matched[2] not like '%/%')
  union
  select 'cms-media-private', matched[1]
  from regexp_matches(document::text, 'https://qrbavxempotptnmflqoq\.supabase\.co/storage/v1/object/authenticated/cms-media-private/((?:news|space|kv)-[a-f0-9-]{36}\.(?:jpg|png|webp|avif))', 'g') matched
  where split_part(matched[1],'-',1)=case cms when 'news_posts' then 'news' when 'space_gallery' then 'space' when 'key_visual' then 'kv' end
  union
  select 'key-visual-originals', item->>'name'
  from jsonb_array_elements(coalesce(document->'originals','[]'::jsonb)) as item
  where cms='key_visual' and item->>'name' ~ '^[a-f0-9-]{36}\.(jpg|png|webp|avif)$';
$body$;

create or replace function public.claim_test_book_cleanup()
returns table(id uuid, bucket text, name text, token uuid)
language plpgsql security definer set search_path = '' as $body$
begin
  if coalesce(auth.role(),'') <> 'service_role' and not exists(select from public.news_admins where user_id=auth.uid()) then
    raise insufficient_privilege;
  end if;
  perform pg_advisory_xact_lock(379112, 1);
  return query
  with observed(document) as (
    select to_jsonb(b)::text from public.recommended_books b
    union all select to_jsonb(p)::text from public.news_posts p
    union all select to_jsonb(s)::text from public.space_gallery s
    union all select to_jsonb(k)::text from public.key_visual k
    union all select to_jsonb(e)::text from public.schedule_events e
    union all select to_jsonb(m)::text from public.schedule_event_memos m
    union all select message_body from public.sms_campaigns
  ), next_file as (
    select q.object_id from test_media.book_removals q
    left join storage.objects o on o.bucket_id=q.bucket_id and o.name=q.object_name
    where (q.verified_at is not null or
      (auth.role()='service_role' and q.bucket_id in ('book-originals','key-visual-originals','cms-media-private') and o.id=q.object_id))
      and (auth.role()='service_role' or q.bucket_id in ('book-media','book-originals'))
      and q.completed_at is null and q.eligible_after <= now()
      and coalesce(q.retry_after,'-infinity') <= now()
      and (o.id is null or (o.id=q.object_id and coalesce(o.updated_at,o.created_at)=q.object_updated_at))
      and not exists(select from test_media.source_protections p where p.bucket_id=q.bucket_id and p.object_name=q.object_name)
      and not exists(select from observed where strpos(replace(replace(document,'%2F','/'),'%2f','/'),q.object_name)>0)
    order by q.eligible_after,q.object_id limit 1
  )
  update test_media.book_removals r set cleanup_token=gen_random_uuid(),attempts=r.attempts+1,
    retry_after=now()+interval '10 minutes' from next_file where r.object_id=next_file.object_id
  returning r.object_id,r.bucket_id,r.object_name,r.cleanup_token;
end;
$body$;

create or replace function public.verify_test_book_cleanup_backup(id uuid, token uuid, sha256 text)
returns boolean language plpgsql set search_path = '' security definer as $body$
begin
  if sha256 is null or sha256 !~ '^[0-9a-f]{64}$' then return false; end if;
  perform pg_advisory_xact_lock(379112, 1);
  update test_media.book_removals r set verified_at=now(),backup_sha256=sha256,
    backup_path=r.object_id::text||'/'||r.object_name
  from storage.objects o, storage.objects b, storage.buckets bucket
  where r.object_id=verify_test_book_cleanup_backup.id
    and r.cleanup_token=verify_test_book_cleanup_backup.token and r.bucket_id in ('book-originals','key-visual-originals','cms-media-private')
    and r.completed_at is null and r.retry_after>now()
    and o.id=r.object_id and o.bucket_id=r.bucket_id and o.name=r.object_name
    and coalesce(o.updated_at,o.created_at)=r.object_updated_at
    and b.bucket_id='test-book-cleanup-backups' and b.name=r.object_id::text||'/'||r.object_name
    and b.metadata->>'size'=o.metadata->>'size'
    and bucket.id=b.bucket_id and not bucket.public;
  return found;
end;
$body$;

create function test_media.queue_unreferenced_managed_uploads() returns void
language sql set search_path = '' as $body$
  insert into test_media.book_removals (object_id,bucket_id,object_name,object_updated_at,eligible_after)
  select o.id,o.bucket_id,o.name,coalesce(o.updated_at,o.created_at),now()
  from storage.objects o
  where o.bucket_id='cms-media-private' and coalesce(o.updated_at,o.created_at)<now()-interval '48 hours'
    and not exists (
      select from (
        select to_jsonb(n)::text as doc from public.news_posts n
        union all select to_jsonb(s)::text from public.space_gallery s
        union all select to_jsonb(k)::text from public.key_visual k
      ) cms where strpos(cms.doc,o.name)>0
    )
  on conflict (object_id) do nothing;
$body$;
revoke all on function test_media.queue_unreferenced_managed_uploads() from public,anon,authenticated;
select cron.schedule('test-managed-media-unreferenced-uploads','13,28,43,58 * * * *',
  'select test_media.queue_unreferenced_managed_uploads()');
