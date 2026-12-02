alter table test_media.book_removals
  add column backup_token uuid,
  add column backup_retry_after timestamptz,
  add constraint public_book_cleanup_requires_backup
    check (bucket_id <> 'book-media' or verified_at is null or
      (backup_path is not null and backup_sha256 is not null));

create function public.claim_test_book_public_backup()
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
    where q.bucket_id='book-media' and q.completed_at is null and q.backup_path is null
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

create function public.finish_test_book_public_backup(id uuid,token uuid,sha256 text)
returns boolean language plpgsql security definer set search_path = '' as $body$
begin
  if sha256 is null or sha256 !~ '^[0-9a-f]{64}$' then return false; end if;
  update test_media.book_removals r set backup_path=r.object_id::text||'/'||r.object_name,
    backup_sha256=sha256,backup_token=null,backup_retry_after=null
  from storage.objects o,storage.objects b,storage.buckets bucket
  where r.object_id=finish_test_book_public_backup.id and r.backup_token=finish_test_book_public_backup.token
    and r.bucket_id='book-media' and r.completed_at is null and r.backup_retry_after>now()
    and o.id=r.object_id and o.bucket_id=r.bucket_id and o.name=r.object_name
    and coalesce(o.updated_at,o.created_at)=r.object_updated_at
    and b.bucket_id='test-book-cleanup-backups' and b.name=r.object_id::text||'/'||r.object_name
    and b.metadata->>'size'=o.metadata->>'size' and bucket.id=b.bucket_id and not bucket.public;
  return found;
end;
$body$;

revoke all on function public.claim_test_book_public_backup(),public.finish_test_book_public_backup(uuid,uuid,text)
  from public,anon,authenticated;
grant execute on function public.claim_test_book_public_backup(),public.finish_test_book_public_backup(uuid,uuid,text)
  to service_role;
