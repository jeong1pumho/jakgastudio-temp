alter table test_media.book_removals
  drop constraint book_removals_bucket_id_check,
  drop constraint public_book_cleanup_requires_backup,
  add constraint cms_cleanup_bucket check (bucket_id in
    ('book-media','book-originals','news-media','space-media','key-visual','key-visual-originals')),
  add constraint public_cms_cleanup_requires_backup
    check (bucket_id in ('book-originals','key-visual-originals') or verified_at is null
      or (backup_path is not null and backup_sha256 is not null));

create function test_media.cms_assets(cms text, document jsonb)
returns table(bucket_id text,object_name text)
language sql stable set search_path = '' as $body$
  select matched[1], matched[2]
  from regexp_matches(document::text,
    'https://qrbavxempotptnmflqoq\.supabase\.co/storage/v1/object/public/(news-media|space-media|key-visual)/((?:posts/|photos/)?[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp|avif))', 'g') as matched
  where (cms='news_posts' and matched[1]='news-media' and matched[2] like 'posts/%')
     or (cms='space_gallery' and matched[1]='space-media' and matched[2] like 'photos/%')
     or (cms='key_visual' and matched[1]='key-visual' and matched[2] not like '%/%')
  union
  select 'key-visual-originals', item->>'name'
  from jsonb_array_elements(coalesce(document->'originals','[]'::jsonb)) as item
  where cms='key_visual' and item->>'name' ~ '^[a-f0-9-]{36}\.(jpg|png|webp|avif)$';
$body$;

create function test_media.queue_removed_cms_assets() returns trigger
language plpgsql security definer set search_path = '' as $body$
declare next_document jsonb;
begin
  if tg_op='UPDATE' then next_document := to_jsonb(new); end if;
  insert into test_media.book_removals as queued
    (object_id,bucket_id,object_name,object_updated_at,eligible_after)
  select o.id,o.bucket_id,o.name,coalesce(o.updated_at,o.created_at),now()+interval '48 hours'
  from (
    select * from test_media.cms_assets(tg_table_name,to_jsonb(old))
    except
    select * from test_media.cms_assets(tg_table_name,next_document)
  ) removed
  join storage.objects o on o.bucket_id=removed.bucket_id and o.name=removed.object_name
  on conflict (object_id) do update set eligible_after=greatest(queued.eligible_after,excluded.eligible_after)
    where queued.object_updated_at=excluded.object_updated_at and queued.completed_at is null;
  return null;
end;
$body$;
revoke all on function test_media.cms_assets(text,jsonb),test_media.queue_removed_cms_assets() from public,anon,authenticated;

create trigger queue_news_storage_cleanup after update of images,content or delete on public.news_posts
for each row execute function test_media.queue_removed_cms_assets();
create trigger queue_space_storage_cleanup after update of images or delete on public.space_gallery
for each row execute function test_media.queue_removed_cms_assets();
create trigger queue_key_visual_storage_cleanup after update of slides,originals or delete on public.key_visual
for each row execute function test_media.queue_removed_cms_assets();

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
      (auth.role()='service_role' and q.bucket_id in ('book-originals','key-visual-originals') and o.id=q.object_id))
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

create or replace function public.claim_test_book_public_backup()
returns table(id uuid,bucket text,name text,token uuid)
language plpgsql security definer set search_path = '' as $body$
begin
  perform pg_advisory_xact_lock(379112,1);
  return query
  with observed(document) as (
    select to_jsonb(b)::text from public.recommended_books b
    union all select to_jsonb(p)::text from public.news_posts p
    union all select to_jsonb(s)::text from public.space_gallery s
    union all select to_jsonb(k)::text from public.key_visual k
    union all select to_jsonb(e)::text from public.schedule_events e
    union all select to_jsonb(m)::text from public.schedule_event_memos m
    union all select message_body from public.sms_campaigns
  ), candidate as (
    select q.object_id from test_media.book_removals q
    join storage.objects o on o.id=q.object_id and o.bucket_id=q.bucket_id and o.name=q.object_name
    where q.bucket_id in ('book-media','news-media','space-media','key-visual') and q.completed_at is null and q.backup_path is null
      and q.eligible_after<=now() and coalesce(q.backup_retry_after,'-infinity')<=now()
      and coalesce(o.updated_at,o.created_at)=q.object_updated_at
      and not exists(select from test_media.source_protections p where p.bucket_id=q.bucket_id and p.object_name=q.object_name)
      and not exists(select from observed where strpos(replace(replace(document,'%2F','/'),'%2f','/'),q.object_name)>0)
    order by q.eligible_after,q.object_id limit 1
  )
  update test_media.book_removals r set backup_token=gen_random_uuid(),backup_retry_after=now()+interval '10 minutes'
  from candidate where r.object_id=candidate.object_id
  returning r.object_id,r.bucket_id,r.object_name,r.backup_token;
end;
$body$;

create or replace function public.finish_test_book_public_backup(id uuid,token uuid,sha256 text)
returns boolean language plpgsql security definer set search_path = '' as $body$
begin
  if sha256 is null or sha256 !~ '^[0-9a-f]{64}$' then return false; end if;
  update test_media.book_removals r set backup_path=r.object_id::text||'/'||r.object_name,
    backup_sha256=sha256,backup_token=null,backup_retry_after=null
  from storage.objects o,storage.objects b,storage.buckets bucket
  where r.object_id=finish_test_book_public_backup.id and r.backup_token=finish_test_book_public_backup.token
    and r.bucket_id in ('book-media','news-media','space-media','key-visual') and r.completed_at is null and r.backup_retry_after>now()
    and o.id=r.object_id and o.bucket_id=r.bucket_id and o.name=r.object_name
    and coalesce(o.updated_at,o.created_at)=r.object_updated_at
    and b.bucket_id='test-book-cleanup-backups' and b.name=r.object_id::text||'/'||r.object_name
    and b.metadata->>'size'=o.metadata->>'size' and bucket.id=b.bucket_id and not bucket.public;
  return found;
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
    and r.cleanup_token=verify_test_book_cleanup_backup.token and r.bucket_id in ('book-originals','key-visual-originals')
    and r.completed_at is null and r.retry_after>now()
    and o.id=r.object_id and o.bucket_id=r.bucket_id and o.name=r.object_name
    and coalesce(o.updated_at,o.created_at)=r.object_updated_at
    and b.bucket_id='test-book-cleanup-backups' and b.name=r.object_id::text||'/'||r.object_name
    and b.metadata->>'size'=o.metadata->>'size'
    and bucket.id=b.bucket_id and not bucket.public;
  return found;
end;
$body$;
