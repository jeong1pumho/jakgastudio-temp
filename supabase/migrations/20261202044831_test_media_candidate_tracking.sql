create table test_media.source_protections (
  bucket_id text not null,
  object_name text not null,
  reason text not null,
  primary key (bucket_id, object_name)
);

insert into test_media.source_protections values
  ('key-visual', '02ffb98f-d98e-4bbe-a43f-4b62546b8894.png', 'key-visual-optimized.json'),
  ('key-visual', '4b2ba3b2-790b-4837-a639-8067c021ecbe.png', 'key-visual-optimized.json'),
  ('key-visual', '612512a7-8950-4933-83d0-57450c18ef05.png', 'key-visual-optimized.json'),
  ('key-visual', '90b1acde-129c-4c33-aec9-2e2c5dde4d1a.png', 'key-visual-optimized.json');

create table test_media.candidates (
  object_id uuid primary key,
  bucket_id text not null,
  object_name text not null,
  bytes bigint not null,
  object_updated_at timestamptz not null,
  first_seen_at timestamptz not null,
  last_seen_at timestamptz not null
);

alter table test_media.source_protections enable row level security;
alter table test_media.candidates enable row level security;
revoke all on all tables in schema test_media from public, anon, authenticated;

create or replace function test_media.scan_inventory() returns void
language sql set search_path = '' as $inventory$
  select pg_advisory_xact_lock(379110, 6);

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
  ), objects as materialized (
    select o.id, o.bucket_id, o.name, coalesce(o.updated_at, o.created_at) as version_at,
      coalesce((o.metadata->>'size')::bigint, 0) as bytes,
      coalesce(o.updated_at, o.created_at) < now() - interval '48 hours'
        and not exists (select 1 from test_media.source_protections p
          where p.bucket_id = o.bucket_id and p.object_name = o.name)
        and not exists (select 1 from observed_references r
          where strpos(r.document, o.name) > 0
             or strpos(r.document, replace(o.name, '/', '%2F')) > 0
             or strpos(r.document, replace(o.name, '/', '%2f')) > 0) as candidate
    from storage.objects o join managed m using (bucket_id)
  ), removed_candidates as (
    delete from test_media.candidates c
    where not exists (select 1 from objects o where o.id = c.object_id and o.candidate)
  ), recorded_candidates as (
    insert into test_media.candidates as previous
      (object_id, bucket_id, object_name, bytes, object_updated_at, first_seen_at, last_seen_at)
    select id, bucket_id, name, bytes, version_at, now(), now() from objects where candidate
    on conflict (object_id) do update set
      bucket_id = excluded.bucket_id, object_name = excluded.object_name, bytes = excluded.bytes,
      object_updated_at = excluded.object_updated_at, last_seen_at = excluded.last_seen_at,
      first_seen_at = case when (previous.bucket_id, previous.object_name, previous.bytes, previous.object_updated_at)
        is distinct from (excluded.bucket_id, excluded.object_name, excluded.bytes, excluded.object_updated_at)
        then excluded.first_seen_at else previous.first_seen_at end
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

select test_media.scan_inventory();
