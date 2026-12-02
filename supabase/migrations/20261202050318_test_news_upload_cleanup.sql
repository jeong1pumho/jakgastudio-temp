alter table public.test_news_uploads
  add column cleanup_token uuid,
  add column retry_after timestamptz,
  add column attempts integer not null default 0;

create function test_media.guard_tracked_news_reference() returns trigger
language plpgsql security definer set search_path = '' as $body$
declare photo text;
begin
  for photo in select distinct match[1] from regexp_matches(replace(replace(to_jsonb(new)::text, '%2F', '/'), '%2f', '/'),
    '(posts/tracked-[0-9a-f-]{36}\.webp)', 'g') as match order by 1
  loop
    perform pg_advisory_xact_lock(379111, hashtext(photo));
    update public.test_news_uploads set first_published_at = coalesce(first_published_at, now())
    where object_name = photo and attempts = 0
      and exists (select 1 from storage.objects o where o.bucket_id = 'news-media' and o.name = photo);
    if not found then
      raise sqlstate 'PT409' using message = '이 사진은 정리 중이거나 이미 정리되었습니다. 사진을 다시 선택해 주세요.';
    end if;
  end loop;
  return new;
end;
$body$;

revoke all on function test_media.guard_tracked_news_reference() from public, anon, authenticated;
drop trigger track_test_news_photo_publication on public.news_posts;
create trigger guard_tracked_news_reference before insert or update of images,content on public.news_posts
for each row execute function test_media.guard_tracked_news_reference();
create trigger guard_tracked_book_reference before insert or update on public.recommended_books
for each row execute function test_media.guard_tracked_news_reference();
create trigger guard_tracked_space_reference before insert or update on public.space_gallery
for each row execute function test_media.guard_tracked_news_reference();
create trigger guard_tracked_key_visual_reference before insert or update on public.key_visual
for each row execute function test_media.guard_tracked_news_reference();
create trigger guard_tracked_schedule_reference before insert or update on public.schedule_events
for each row execute function test_media.guard_tracked_news_reference();
create trigger guard_tracked_schedule_memo_reference before insert or update on public.schedule_event_memos
for each row execute function test_media.guard_tracked_news_reference();
create trigger guard_tracked_sms_reference before insert or update on public.sms_campaigns
for each row execute function test_media.guard_tracked_news_reference();

create function public.test_news_upload_can_insert(name text) returns boolean
language plpgsql security definer set search_path = '' as $body$
begin
  perform pg_advisory_xact_lock(379111, hashtext(name));
  return exists (select 1 from public.test_news_uploads u where u.object_name = name
    and u.created_by = auth.uid() and u.attempts = 0 and u.first_published_at is null
    and u.registered_at >= now() - interval '48 hours');
end;
$body$;
revoke all on function public.test_news_upload_can_insert(text) from public, anon, authenticated;
grant execute on function public.test_news_upload_can_insert(text) to authenticated;
create policy "Tracked NEWS uploads require active registration" on storage.objects
as restrictive for insert to authenticated with check (
  bucket_id <> 'news-media' or name not like 'posts/tracked-%' or public.test_news_upload_can_insert(name)
);

create function public.claim_test_news_upload_cleanup()
returns table (name text, token uuid)
language plpgsql security definer set search_path = '' as $body$
declare photo text;
begin
  if not exists(select 1 from public.news_admins where user_id = auth.uid()) then
    raise insufficient_privilege;
  end if;
  for photo in select u.object_name from public.test_news_uploads u
  left join storage.objects o on o.bucket_id = 'news-media' and o.name = u.object_name
  where u.first_published_at is null and u.registered_at < now() - interval '48 hours'
    and (o.id is null or o.updated_at < now() - interval '48 hours') and coalesce(u.retry_after, '-infinity') <= now()
  order by u.registered_at, u.object_name
  loop
  if not pg_try_advisory_xact_lock(379111, hashtext(photo)) then continue; end if;
  return query update public.test_news_uploads u set cleanup_token = gen_random_uuid(),
    retry_after = now() + interval '10 minutes', attempts = u.attempts + 1
  where u.object_name = photo and u.first_published_at is null
    and not exists (select 1 from storage.objects o where o.bucket_id = 'news-media' and o.name = photo
      and o.updated_at >= now() - interval '48 hours')
    and coalesce(u.retry_after, '-infinity') <= now()
    and not exists (select 1 from test_media.source_protections p where p.bucket_id = 'news-media' and p.object_name = photo)
    and not exists (
      select 1 from (
        select to_jsonb(p)::text as document from public.news_posts p
        union all select to_jsonb(b)::text from public.recommended_books b
        union all select to_jsonb(s)::text from public.space_gallery s
        union all select to_jsonb(k)::text from public.key_visual k
        union all select to_jsonb(e)::text from public.schedule_events e
        union all select to_jsonb(m)::text from public.schedule_event_memos m
        union all select message_body from public.sms_campaigns
      ) observed where strpos(replace(replace(document, '%2F', '/'), '%2f', '/'), photo) > 0
    ) returning u.object_name, u.cleanup_token;
  if found then return; end if;
  end loop;
end;
$body$;

create function public.finish_test_news_upload_cleanup(name text, token uuid)
returns boolean language plpgsql security definer set search_path = '' as $body$
begin
  if not exists(select 1 from public.news_admins where user_id = auth.uid()) then
    raise insufficient_privilege;
  end if;
  perform pg_advisory_xact_lock(379111, hashtext(name));
  if exists(select 1 from storage.objects o where o.bucket_id='news-media' and o.name=finish_test_news_upload_cleanup.name) then
    return false;
  end if;
  delete from public.test_news_uploads u where u.object_name=finish_test_news_upload_cleanup.name
    and u.cleanup_token=finish_test_news_upload_cleanup.token and u.first_published_at is null;
  return found;
end;
$body$;

revoke all on function public.claim_test_news_upload_cleanup(), public.finish_test_news_upload_cleanup(text, uuid) from public, anon, authenticated;
grant execute on function public.claim_test_news_upload_cleanup(), public.finish_test_news_upload_cleanup(text, uuid) to authenticated;
