-- Test only. Internal cancellation details and archived schedules are never public.
alter table public.news_posts drop constraint news_posts_status_check,
 add constraint news_posts_status_check check(status in ('ongoing','ended','hidden'));
create table public.studio_event_control(
 news_id uuid primary key references public.news_posts(id) on delete cascade,
 auto_id uuid unique references public.schedule_events(id) on delete restrict,
 cancelled boolean not null default false, reason text not null default '' check(length(reason)<=2000),
 archive jsonb, cancelled_at timestamptz
);
alter table public.participant_events add column original_deleted_at timestamptz;
alter table public.participant_registrations
 add column refund_target integer not null default 0,
 add column refund_since date, add column refund_done date,
 add column refund_note text not null default '' check(length(refund_note)<=1000);
update public.participant_registrations r set refund_target=case when e.status='cancelled' then r.received_krw else r.refund_krw end,
 refund_since=case when e.status='cancelled' and r.received_krw>r.refund_krw then (now() at time zone 'Asia/Seoul')::date end
 from public.participant_events e where e.id=r.event_id and (r.refund_krw>0 or e.status='cancelled');
alter table public.participant_registrations add constraint refund_limits check(refund_target between refund_krw and received_krw);
create table public.studio_refund_history(
 id uuid primary key default gen_random_uuid(),registration_id uuid not null, event_id uuid not null,
 before_values jsonb,after_values jsonb,changed_at timestamptz not null default now(),changed_by uuid default auth.uid()
);
create index studio_refund_reg_idx on public.studio_refund_history(registration_id,changed_at desc);
alter table public.studio_event_control enable row level security;
revoke all on public.studio_event_control from public,anon,authenticated;
grant select,insert,update,delete on public.studio_event_control to authenticated;
create policy studio_admin on public.studio_event_control for all to authenticated using(exists(select from public.news_admins where user_id=(select auth.uid()))) with check(exists(select from public.news_admins where user_id=(select auth.uid())));
alter table public.studio_refund_history enable row level security;
revoke all on public.studio_refund_history from public,anon,authenticated;
grant select,insert on public.studio_refund_history to authenticated;
create policy studio_admin on public.studio_refund_history for all to authenticated using(exists(select from public.news_admins where user_id=(select auth.uid()))) with check(exists(select from public.news_admins where user_id=(select auth.uid())));

create function public.studio_refund_guard() returns trigger language plpgsql security invoker set search_path='' as $$
declare d date:=(now() at time zone 'Asia/Seoul')::date; a jsonb; b jsonb; cancelled boolean;
begin
 if tg_op='DELETE' then
  if old.refund_target>old.refund_krw then raise exception '미환불 금액이 있어 삭제할 수 없습니다.' using errcode='22023'; end if;
  return old;
 end if;
 select status='cancelled' into cancelled from public.participant_events where id=new.event_id for share;
 if new.refund_krw>new.received_krw or new.refund_target>new.received_krw then raise exception '환불액은 수납액을 초과할 수 없습니다.' using errcode='22023'; end if;
 if cancelled then new.refund_target:=new.received_krw;
 else new.refund_target:=greatest(new.refund_krw,new.refund_target); end if;
 if new.refund_target>new.refund_krw then
  new.refund_since:=case when old.refund_target>old.refund_krw then coalesce(old.refund_since,d) else d end;
  new.refund_done:=null;
 elsif new.refund_target>0 then
  new.refund_since:=coalesce(old.refund_since,d);
  new.refund_done:=coalesce(new.refund_done,d);
 else new.refund_since:=null; new.refund_done:=null;
 end if;
 if new.refund_done>d then raise exception '환불 완료일은 오늘 이후로 지정할 수 없습니다.' using errcode='22023'; end if;
 new.updated_at:=clock_timestamp();
 if tg_op='UPDATE' then a:=jsonb_build_array(old.received_krw,old.refund_target,old.refund_krw,old.refund_done,old.refund_note); end if;
 b:=jsonb_build_array(new.received_krw,new.refund_target,new.refund_krw,new.refund_done,new.refund_note);
 if a is distinct from b and (coalesce(old.refund_target,0)>0 or new.refund_target>0 or new.refund_note<>'') then
  insert into public.studio_refund_history(registration_id,event_id,before_values,after_values) values(new.id,new.event_id,a,b);
 end if;
 return new;
end $$;
create trigger studio_refund_guard before insert or update or delete on public.participant_registrations for each row execute function public.studio_refund_guard();

create function public.studio_participant_status() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_when='BEFORE' then
  if new.news_id is not null then
   new.original_deleted_at:=null;
   if exists(select from public.studio_event_control where news_id=new.news_id and cancelled) then new.status:='cancelled'; end if;
  elsif old.news_id is not null and not exists(select from public.news_posts where id=old.news_id) then new.original_deleted_at:=now(); end if;
 elsif new.status='cancelled' and old.status is distinct from new.status then
  update public.participant_registrations set refund_target=received_krw where event_id=new.id and received_krw>0;
 end if;
 return new;
end $$;
create trigger studio_pe_guard before insert or update on public.participant_events for each row execute function public.studio_participant_status();
create trigger studio_pe_refund after update on public.participant_events for each row execute function public.studio_participant_status();

create function public.studio_protect_schedule() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if exists(select from public.studio_event_control where auto_id=old.id) then raise exception '자동 연동 일정입니다. 모임·행사에서 수정하거나 삭제해 주세요.' using errcode='22023'; end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
create trigger studio_protect_schedule before update or delete on public.schedule_events for each row execute function public.studio_protect_schedule();
revoke execute on function public.studio_refund_guard(), public.studio_participant_status(), public.studio_protect_schedule() from public,anon,authenticated;

create function public.studio_refund_summary() returns table(event_id uuid,news_id uuid,title text,status text,total bigint,paid bigint,received bigint,refunded bigint,planned bigint,pending bigint,due bigint)
language sql stable security invoker set search_path='' as $$
 select e.id,e.news_id,e.title,e.status,count(r.id),count(*) filter(where r.received_krw>0),coalesce(sum(r.received_krw),0),coalesce(sum(r.refund_krw),0),coalesce(sum(r.refund_target),0),count(*) filter(where r.refund_target>r.refund_krw),coalesce(sum(r.refund_target-r.refund_krw),0)
 from public.participant_events e left join public.participant_registrations r on r.event_id=e.id
 where exists(select from public.news_admins where user_id=auth.uid()) group by e.id
$$;
revoke execute on function public.studio_refund_summary() from public,anon;
grant execute on function public.studio_refund_summary() to authenticated;
create or replace function public.save_news_calendar(p_id uuid,p_post jsonb,p_plan jsonb)
returns setof public.news_posts language plpgsql security invoker set search_path='' as $$
declare
 n public.news_posts; eid uuid:=(p_plan->>'id')::uuid; action text:=p_plan->>'action';
 ctrl public.studio_event_control; cancel_now boolean:=coalesce((p_plan->>'cancelled')::boolean,false);
 previous_status text; saved uuid; snapshot jsonb;
 is_show boolean; day date; memo text; lastday date;
begin
 if not exists(select from public.news_admins where user_id=auth.uid()) then raise insufficient_privilege; end if;
 if p_id is not null then
  select * into strict n from public.news_posts where id=p_id for update;
  previous_status:=n.status;
  if p_plan->>'news_version' is not null and n.updated_at<>(p_plan->>'news_version')::timestamptz then raise exception '다른 창에서 변경했습니다. 새로고침 후 다시 확인해 주세요.' using errcode='22023'; end if;
  select * into ctrl from public.studio_event_control where news_id=p_id for update;
 end if;
 if action='delete_post' then
  delete from public.studio_event_control where news_id=p_id;
  delete from public.schedule_events where id=ctrl.auto_id;
  delete from public.news_posts where id=p_id;
  return;
 end if;
 if eid is distinct from ctrl.auto_id then raise exception '자동 연동 일정이 변경되었습니다. 새로고침 후 다시 확인해 주세요.' using errcode='22023'; end if;
 if eid is not null then
  perform from public.calendar_event_news l join public.schedule_events s on s.id=l.event_id
   where l.news_post_id=p_id and l.event_id=eid and (p_plan->>'version' is null or s.updated_at=(p_plan->>'version')::timestamptz) for update;
  if not found then raise exception '연결 일정이 변경되었습니다. 새로고침해 주세요.' using errcode='22023'; end if;
 end if;
 if eid is not null then
  select to_jsonb(s)||jsonb_build_object('memo',coalesce(m.memo,'')) into snapshot from public.schedule_events s left join public.schedule_event_memos m on m.event_id=s.id where s.id=eid;
  update public.studio_event_control set auto_id=null where news_id=p_id;
 end if;
 n:=jsonb_populate_record(n,p_post);
 if cancel_now then
  n.status:=case when p_plan->>'visible'='false' then 'hidden' else 'ended' end;
  action:='remove';
 end if;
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
 elsif action='none' and eid is null then null;
 elsif action='save' then
  is_show:=n.event_type='exhibition';
  day:=coalesce((p_plan->>'day')::date,n.event_date_start);
  if day is null or day<'2026-10-22' or day>'2100-12-31' or (n.event_date_start is not null and day not between n.event_date_start and coalesce(n.event_date_end,n.event_date_start)) then
    raise exception '행사 날짜를 확인해 주세요.' using errcode='22023';
  end if;
  if is_show then day:=coalesce(n.event_date_start,day); lastday:=coalesce(n.event_date_end,day); end if;
  select m.memo into memo from public.schedule_event_memos m where m.event_id=eid;
  if eid is null and ctrl.cancelled then memo:=ctrl.archive->>'memo'; end if;
  saved:=public.save_classified_event(jsonb_build_object('id',eid,'event_date',day,'event_end_date',lastday,
   'category',case when is_show then 'exhibition' when n.operator_type='rental' then 'rental' else 'meeting' end,
   'title',coalesce(nullif(btrim(p_plan->>'title'),''),n.title),'event_type',n.event_type,'operator_type',n.operator_type,
   'start_time',case when is_show then '00:00' else p_plan->>'start' end,'end_time',case when is_show then '24:00' else p_plan->>'end' end,
   'memo',memo,'news_post_id',n.id));
 else raise exception '캘린더 처리 방법을 확인해 주세요.' using errcode='22023';
 end if;
 insert into public.studio_event_control(news_id,auto_id,cancelled,reason,archive,cancelled_at)
 values(n.id,saved,cancel_now,case when cancel_now then coalesce(p_plan->>'reason','') else coalesce(ctrl.reason,'') end,
 case when cancel_now then coalesce(snapshot,ctrl.archive) else ctrl.archive end,
 case when cancel_now and not coalesce(ctrl.cancelled,false) then now() else ctrl.cancelled_at end)
 on conflict(news_id) do update set auto_id=excluded.auto_id,cancelled=excluded.cancelled,reason=excluded.reason,archive=excluded.archive,cancelled_at=excluded.cancelled_at;
 if cancel_now or n.status='ended' or previous_status in ('hidden','ended') then
  update public.participant_events set status=case when cancel_now then 'cancelled' when n.status='ended' then 'ended' else 'open' end
   where news_id=n.id and (cancel_now or n.status='ended' or previous_status is distinct from n.status);
 end if;
 return next n;
end $$;
revoke execute on function public.save_news_calendar(uuid,jsonb,jsonb) from public,anon;
grant execute on function public.save_news_calendar(uuid,jsonb,jsonb) to authenticated;
notify pgrst,'reload schema';
