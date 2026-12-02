alter table test_media.book_removals
  add column verified_at timestamptz,
  add column cleanup_token uuid,
  add column retry_after timestamptz,
  add column attempts integer not null default 0,
  add column completed_at timestamptz;

create function test_media.guard_book_asset_cleanup() returns trigger
language plpgsql security definer set search_path = '' as $body$
declare document text := replace(replace(to_jsonb(new)::text, '%2F', '/'), '%2f', '/');
begin
  perform pg_advisory_xact_lock(379112, 1);
  if exists (select from test_media.book_removals r where r.attempts > 0 and strpos(document,r.object_name)>0) then
    raise sqlstate 'PT409' using message = '정리 중이거나 이미 정리된 도서 사진입니다. 사진을 다시 선택해 주세요.';
  end if;
  return new;
end;
$body$;
revoke all on function test_media.guard_book_asset_cleanup() from public, anon, authenticated;

do $triggers$
declare target text;
begin
  foreach target in array array['recommended_books','news_posts','space_gallery','key_visual',
    'schedule_events','schedule_event_memos','sms_campaigns'] loop
    execute format('create trigger guard_book_asset_cleanup before insert or update on public.%I
      for each row execute function test_media.guard_book_asset_cleanup()', target);
  end loop;
end;
$triggers$;

create function public.claim_test_book_cleanup()
returns table(id uuid, bucket text, name text, token uuid)
language plpgsql security definer set search_path = '' as $body$
begin
  if not exists(select from public.news_admins where user_id=auth.uid()) then raise insufficient_privilege; end if;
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

create function public.test_book_object_deletion_allowed(id uuid, bucket text, name text, object_version timestamptz)
returns boolean language sql stable security definer set search_path = '' as $body$
  select exists(select from public.news_admins where user_id=auth.uid())
    and exists(select from test_media.book_removals r where r.object_id=id and r.bucket_id=bucket
      and r.object_name=name and r.object_updated_at=object_version and r.verified_at is not null
      and r.completed_at is null and r.cleanup_token is not null and r.retry_after>now());
$body$;

create policy "Admins delete reserved private book originals" on storage.objects for delete to authenticated
using (bucket_id='book-originals' and public.test_book_object_deletion_allowed(id,bucket_id,name,coalesce(updated_at,created_at)));
create policy "Book deletions require a verified reservation" on storage.objects as restrictive for delete to authenticated
using (bucket_id not in ('book-media','book-originals') or public.test_book_object_deletion_allowed(id,bucket_id,name,coalesce(updated_at,created_at)));

create function public.finish_test_book_cleanup(id uuid, token uuid)
returns boolean language plpgsql security definer set search_path = '' as $body$
begin
  if not exists(select from public.news_admins where user_id=auth.uid()) then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(379112, 1);
  update test_media.book_removals r set completed_at=now(),cleanup_token=null,retry_after=null
  where r.object_id=id and r.cleanup_token=token and r.completed_at is null
    and not exists(select from storage.objects o where o.bucket_id=r.bucket_id and o.name=r.object_name);
  return found;
end;
$body$;

revoke all on function public.claim_test_book_cleanup(), public.finish_test_book_cleanup(uuid,uuid),
  public.test_book_object_deletion_allowed(uuid,text,text,timestamptz) from public, anon, authenticated;
grant execute on function public.claim_test_book_cleanup(), public.finish_test_book_cleanup(uuid,uuid),
  public.test_book_object_deletion_allowed(uuid,text,text,timestamptz) to authenticated;
