-- Shared event classification. Keep legacy calendar categories for layout and availability.
alter table public.schedule_events
 add column event_type text check (event_type in ('reading','writing','exhibition','themed','special')),
 add column operator_type text check (operator_type in ('studio','rental'));

-- Only infer classifications confirmed by an existing matching link.
update public.schedule_events e set event_type=n.event_type,operator_type=n.operator_type
from public.calendar_event_news l join public.news_posts n on n.id=l.news_post_id
where e.id=l.event_id and n.operator_type='studio' and
 ((e.category='meeting' and n.event_type in ('reading','writing','special','themed')) or
  (e.category='exhibition' and n.event_type='exhibition'));
grant select(event_type,operator_type) on public.schedule_events to anon,authenticated;
create function public.save_classified_event(p_data jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare
 e public.schedule_events; n public.news_posts; link uuid; saved uuid;
begin
 if not exists(select from public.news_admins where user_id=auth.uid()) then raise insufficient_privilege; end if;
 e:=jsonb_populate_record(null::public.schedule_events,p_data);
 link:=(p_data->>'news_post_id')::uuid;
 if e.category='closure' then
  e.event_type:=null; e.operator_type:=null; link:=null;
 elsif e.category='custom' and exists(select from public.schedule_events where id=e.id and category='custom') then
  e.event_type:=null; e.operator_type:=null;
 elsif e.event_type is null or e.operator_type is null or
   e.category is distinct from (case when e.event_type='exhibition' then 'exhibition' when e.operator_type='rental' then 'rental' else 'meeting' end)
 then raise exception '콘텐츠 유형과 운영 구분을 확인해 주세요.' using errcode='22023';
 end if;
 if link is not null then
  select * into n from public.news_posts where id=link for share;
  if not found or (e.category<>'custom' and (n.event_type is distinct from e.event_type or n.operator_type is distinct from e.operator_type)) then
   raise exception '연결 게시물의 콘텐츠 유형과 운영 구분이 다릅니다.' using errcode='22023';
  end if;
 end if;
 saved:=public.save_calendar_period(e.id,e.event_date,e.event_end_date,e.category,e.category_label,e.title,e.start_time,e.end_time,
  coalesce(p_data->>'memo',''),case when e.operator_type='rental' then null else link end);
 update public.schedule_events set event_type=e.event_type,operator_type=e.operator_type where id=saved;
 if link is not null and e.operator_type='rental' then
  insert into public.calendar_event_news(event_id,news_post_id) values(saved,link);
 end if;
 return saved;
end $$;
revoke execute on function public.save_classified_event(jsonb) from public,anon;
grant execute on function public.save_classified_event(jsonb) to authenticated;

-- Save post and its selected calendar entry in one transaction.
create function public.save_news_calendar(p_id uuid,p_post jsonb,p_plan jsonb)
returns setof public.news_posts language plpgsql security invoker set search_path='' as $$
declare
 n public.news_posts; eid uuid:=(p_plan->>'id')::uuid; action text:=p_plan->>'action';
 is_show boolean; day date; memo text; lastday date;
begin
 if not exists(select from public.news_admins where user_id=auth.uid()) then raise insufficient_privilege; end if;
 if p_id is not null then
  select * into strict n from public.news_posts where id=p_id for update;
 end if;
 if eid is not null then
  perform from public.calendar_event_news l join public.schedule_events s on s.id=l.event_id
   where l.news_post_id=p_id and l.event_id=eid and (p_plan->>'version' is null or s.updated_at=(p_plan->>'version')::timestamptz) for update;
  if not found then raise exception '연결 일정이 변경되었습니다. 새로고침해 주세요.' using errcode='22023'; end if;
 end if;
 if action='delete_post' then
  if p_plan->>'remove'='yes' and eid is not null then delete from public.schedule_events where id=eid; end if;
  delete from public.news_posts where id=p_id;
  return;
 end if;
 n:=jsonb_populate_record(n,p_post);
 if p_id is null then
  insert into public.news_posts(slug,title,content,images,cover_index,status,sort_order,event_date_start,event_date_end,event_type,operator_type,external_organizer,price_krw,published_at)
  values(n.slug,n.title,n.content,n.images,n.cover_index,n.status,n.sort_order,n.event_date_start,n.event_date_end,n.event_type,n.operator_type,n.external_organizer,n.price_krw,n.published_at)
  returning * into n;
 else
  update public.news_posts set slug=n.slug,title=n.title,content=n.content,images=n.images,cover_index=n.cover_index,status=n.status,sort_order=n.sort_order,
   event_date_start=n.event_date_start,event_date_end=n.event_date_end,event_type=n.event_type,operator_type=n.operator_type,external_organizer=n.external_organizer,price_krw=n.price_krw,published_at=n.published_at
   where id=p_id returning * into strict n;
 end if;
 if action='remove' then
  delete from public.schedule_events where id=eid;
 elsif action='detach' then
  delete from public.calendar_event_news where event_id=eid;
 elsif action='save' then
  is_show:=n.event_type='exhibition';
  day:=coalesce((p_plan->>'day')::date,n.event_date_start);
  if day is null or day<'2026-10-22' or day>'2100-12-31' or (n.event_date_start is not null and day not between n.event_date_start and coalesce(n.event_date_end,n.event_date_start)) then
    raise exception '행사 날짜를 확인해 주세요.' using errcode='22023';
  end if;
  if is_show then day:=coalesce(n.event_date_start,day); lastday:=coalesce(n.event_date_end,day); end if;
  select m.memo into memo from public.schedule_event_memos m where m.event_id=eid;
  perform public.save_classified_event(jsonb_build_object('id',eid,'event_date',day,'event_end_date',lastday,
   'category',case when is_show then 'exhibition' when n.operator_type='rental' then 'rental' else 'meeting' end,
   'title',coalesce(nullif(btrim(p_plan->>'title'),''),n.title),'event_type',n.event_type,'operator_type',n.operator_type,
   'start_time',case when is_show then '00:00' else p_plan->>'start' end,'end_time',case when is_show then '24:00' else p_plan->>'end' end,
   'memo',memo,'news_post_id',n.id));
 else raise exception '캘린더 처리 방법을 확인해 주세요.' using errcode='22023';
 end if;
 return next n;
end $$;
revoke execute on function public.save_news_calendar(uuid,jsonb,jsonb) from public,anon;
grant execute on function public.save_news_calendar(uuid,jsonb,jsonb) to authenticated;
notify pgrst,'reload schema';
