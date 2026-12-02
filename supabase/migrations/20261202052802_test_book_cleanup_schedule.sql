create extension if not exists pg_net with schema extensions;
create table test_media.book_cleanup_scheduler (
  singleton boolean primary key default true check (singleton),
  secret text not null
);
alter table test_media.book_cleanup_scheduler enable row level security;
revoke all on test_media.book_cleanup_scheduler from public, anon, authenticated;
insert into test_media.book_cleanup_scheduler(secret) values (gen_random_uuid()::text || gen_random_uuid()::text);

create function public.check_test_book_cleanup_secret(provided text) returns boolean
language sql stable security definer set search_path = '' as $body$
 select exists(select from test_media.book_cleanup_scheduler where secret=provided);
$body$;
revoke all on function public.check_test_book_cleanup_secret(text) from public, anon, authenticated;
grant execute on function public.check_test_book_cleanup_secret(text) to service_role;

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
    where q.verified_at is not null and q.completed_at is null and q.eligible_after <= now()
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

create or replace function public.finish_test_book_cleanup(id uuid, token uuid)
returns boolean language plpgsql security definer set search_path = '' as $body$
begin
  if coalesce(auth.role(),'') <> 'service_role' and not exists(select from public.news_admins where user_id=auth.uid()) then
    raise insufficient_privilege;
  end if;
  perform pg_advisory_xact_lock(379112, 1);
  update test_media.book_removals r set completed_at=now(),cleanup_token=null,retry_after=null
  where r.object_id=id and r.cleanup_token=token and r.completed_at is null
    and not exists(select from storage.objects o where o.bucket_id=r.bucket_id and o.name=r.object_name);
  return found;
end;
$body$;

grant execute on function public.claim_test_book_cleanup(), public.finish_test_book_cleanup(uuid,uuid) to service_role;

create function test_media.run_book_cleanup() returns bigint
language sql set search_path = '' as $body$
  select net.http_post(
    url := 'https://qrbavxempotptnmflqoq.supabase.co/functions/v1/test-book-cleanup',
    headers := jsonb_build_object('Content-Type','application/json','X-Book-Cleanup-Secret',secret),
    timeout_milliseconds := 45000
  ) from test_media.book_cleanup_scheduler;
$body$;
revoke all on function test_media.run_book_cleanup() from public, anon, authenticated;
select cron.schedule('test-book-storage-cleanup','*/15 * * * *','select test_media.run_book_cleanup()');
