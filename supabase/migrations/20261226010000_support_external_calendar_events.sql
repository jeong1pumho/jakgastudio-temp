set local lock_timeout='4s';
alter table public.news_posts drop constraint news_posts_operator_type_values,
 add constraint news_posts_operator_type_values check(operator_type in ('studio','rental','external'));
alter table public.schedule_events drop constraint schedule_events_operator_type_check,
 add constraint schedule_events_operator_type_check check(operator_type in ('studio','rental','external')),
 drop constraint schedule_no_time_overlap,
 add constraint schedule_no_time_overlap exclude using gist(tsrange(event_date+start_time,event_date+end_time,'[)') with &&)
 where(category<>'exhibition' and not (category='meeting' and operator_type is not distinct from 'external')) deferrable initially immediate;
alter policy calendar_event_news_public_read on public.calendar_event_news using (
 exists(select 1 from public.schedule_events e join public.news_posts n on n.id=calendar_event_news.news_post_id
 where e.id=calendar_event_news.event_id and e.category in ('meeting','custom','exhibition')
 and n.operator_type=case when e.operator_type='external' then 'external' else 'studio' end
 and n.status in ('ongoing','ended') and n.published_at is not null));
CREATE OR REPLACE FUNCTION public.save_classified_event(p_data jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
 -- The period helper writes the time before the operator is assigned.
 set constraints public.schedule_no_time_overlap deferred;
 saved:=public.save_calendar_period(e.id,e.event_date,e.event_end_date,e.category,e.category_label,e.title,e.start_time,e.end_time,
  coalesce(p_data->>'memo',''),case when e.operator_type in ('rental','external') then null else link end);
 update public.schedule_events set event_type=e.event_type,operator_type=e.operator_type where id=saved;
 set constraints public.schedule_no_time_overlap immediate;
 if link is not null and e.operator_type in ('rental','external') then
  insert into public.calendar_event_news(event_id,news_post_id) values(saved,link);
 end if;
 return saved;
end $function$
;