alter table test_media.book_removals
  add column backup_path text,
  add column backup_sha256 text;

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
      (auth.role()='service_role' and q.bucket_id='book-originals' and o.id=q.object_id))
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

create function public.test_book_cleanup_backup_needed(id uuid, token uuid)
returns boolean language sql stable set search_path = '' security definer as $body$
  select r.verified_at is null from test_media.book_removals r
  where r.object_id=id and r.cleanup_token=token and r.completed_at is null and r.retry_after>now();
$body$;

create function public.verify_test_book_cleanup_backup(id uuid, token uuid, sha256 text)
returns boolean language plpgsql set search_path = '' security definer as $body$
begin
  if sha256 is null or sha256 !~ '^[0-9a-f]{64}$' then return false; end if;
  perform pg_advisory_xact_lock(379112, 1);
  update test_media.book_removals r set verified_at=now(),backup_sha256=sha256,
    backup_path=r.object_id::text||'/'||r.object_name
  from storage.objects o, storage.objects b, storage.buckets bucket
  where r.object_id=verify_test_book_cleanup_backup.id
    and r.cleanup_token=verify_test_book_cleanup_backup.token and r.bucket_id='book-originals'
    and r.completed_at is null and r.retry_after>now()
    and o.id=r.object_id and o.bucket_id=r.bucket_id and o.name=r.object_name
    and coalesce(o.updated_at,o.created_at)=r.object_updated_at
    and b.bucket_id='test-book-cleanup-backups' and b.name=r.object_id::text||'/'||r.object_name
    and b.metadata->>'size'=o.metadata->>'size'
    and bucket.id=b.bucket_id and not bucket.public;
  return found;
end;
$body$;

revoke all on function public.test_book_cleanup_backup_needed(uuid,uuid),
  public.verify_test_book_cleanup_backup(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.test_book_cleanup_backup_needed(uuid,uuid),
  public.verify_test_book_cleanup_backup(uuid,uuid,text) to service_role;
