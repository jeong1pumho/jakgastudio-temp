create extension if not exists pg_cron with schema pg_catalog;

create table public.test_media_inventory (
  bucket_id text primary key,
  scanned_at timestamptz not null,
  objects bigint not null,
  bytes bigint not null,
  unreferenced_candidates bigint not null,
  candidate_bytes bigint not null
);

alter table public.test_media_inventory enable row level security;
revoke all on table public.test_media_inventory from public, anon, authenticated;
grant select on table public.test_media_inventory to authenticated;
create policy "Test media inventory admin read" on public.test_media_inventory
for select to authenticated using (
  exists (select 1 from public.news_admins where user_id = (select auth.uid()))
);

create schema test_media;
revoke all on schema test_media from public, anon, authenticated;

create function test_media.scan_inventory() returns void
language sql set search_path = '' as $inventory$
  with managed(bucket_id) as (values ('news-media'), ('space-media'), ('book-media'),
      ('book-originals'), ('key-visual'), ('key-visual-originals')),
  observed_references as (
    select to_jsonb(p)::text as document from public.news_posts p
    union all select to_jsonb(b)::text from public.recommended_books b
    union all select to_jsonb(s)::text from public.space_gallery s
    union all select to_jsonb(k)::text from public.key_visual k
    union all select to_jsonb(e)::text from public.schedule_events e
    union all select to_jsonb(m)::text from public.schedule_event_memos m
    union all select message_body from public.sms_campaigns
  ), objects as (
    select o.bucket_id, o.name, coalesce((o.metadata->>'size')::bigint, 0) as bytes,
      o.created_at < now() - interval '48 hours' and not exists (
        select 1 from observed_references r
        where strpos(r.document, o.name) > 0
           or strpos(r.document, replace(o.name, '/', '%2F')) > 0
           or strpos(r.document, replace(o.name, '/', '%2f')) > 0
      ) as candidate
    from storage.objects o join managed m using (bucket_id)
  )
  insert into public.test_media_inventory
    (bucket_id, scanned_at, objects, bytes, unreferenced_candidates, candidate_bytes)
  select m.bucket_id, now(), count(o.name), coalesce(sum(o.bytes), 0),
    count(o.name) filter (where o.candidate), coalesce(sum(o.bytes) filter (where o.candidate), 0)
  from managed m left join objects o using (bucket_id)
  group by m.bucket_id
  on conflict (bucket_id) do update set
    scanned_at = excluded.scanned_at, objects = excluded.objects, bytes = excluded.bytes,
    unreferenced_candidates = excluded.unreferenced_candidates, candidate_bytes = excluded.candidate_bytes;
$inventory$;

revoke all on function test_media.scan_inventory() from public, anon, authenticated;
select test_media.scan_inventory();
select cron.schedule('test-media-inventory', '17 19 * * *', 'select test_media.scan_inventory()');
