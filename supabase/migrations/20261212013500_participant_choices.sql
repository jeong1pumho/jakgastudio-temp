-- Test-only participant status and application channel choices.
lock table public.participant_registrations in access exclusive mode;
do $$
begin
 if exists(select 1 from public.participant_registrations where application_status='waiting') then
  raise exception '기존 대기 상태 기록이 생겼습니다. 확인 후 변경하세요.';
 end if;
 if exists(select 1 from public.participant_registrations where application_method not in ('sms','other','daangn')) then
  raise exception '별도 분류가 필요한 기존 신청 방법이 생겼습니다.';
 end if;
end $$;
alter table public.participant_registrations
 drop constraint participant_registrations_application_status_check,
 drop constraint participant_registrations_application_method_check;
update public.participant_registrations set application_method='own' where application_method='sms';
alter table public.participant_registrations
 alter column application_method set default 'own',
 add constraint participant_registrations_application_status_check check(application_status in ('applied','confirmed','cancelled')),
 add constraint participant_registrations_application_method_check check(application_method in ('own','naver','daangn','other'));
-- Preserve existing ambiguous 'other' records; never allow new ones.
create function public.participant_guard_legacy_method() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.application_method='other' then
  if tg_op='INSERT' then raise exception '신청 방법을 선택해 주세요.' using errcode='23514'; end if;
  if old.application_method is distinct from 'other' then raise exception '신청 방법을 선택해 주세요.' using errcode='23514'; end if;
 end if;
 return new;
end $$;
revoke all on function public.participant_guard_legacy_method() from public,anon,authenticated;
create trigger participant_guard_legacy_method before insert or update of application_method on public.participant_registrations
 for each row execute function public.participant_guard_legacy_method();

create or replace function public.participant_register_batch(p_event uuid,p_rows jsonb)
returns integer language plpgsql security invoker set search_path='' as $$
declare ev public.participant_events%rowtype; rowdata jsonb; pid uuid; n text; ph text; inserted integer:=0;
begin
 if not exists(select 1 from public.news_admins where user_id=(select auth.uid())) then
  raise exception '관리자 권한이 없습니다.' using errcode='42501';
 end if;
 select * into ev from public.participant_events where id=p_event for share;
 if not found then raise exception '행사를 찾을 수 없습니다.'; end if;
 if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 200 then
  raise exception '등록 인원은 1~200명이어야 합니다.';
 end if;
 for rowdata in select value from jsonb_array_elements(p_rows) loop
  pid:=nullif(rowdata->>'person_id','')::uuid;
  if pid is not null then
   if not exists(select 1 from public.participant_people where id=pid) then raise exception '참가자를 찾을 수 없습니다.'; end if;
  else
   n:=btrim(coalesce(rowdata->>'name',''));
   ph:=nullif(rowdata->>'phone','');
   if length(n) not between 1 and 80 then raise exception '참가자명을 확인해 주세요.'; end if;
   if ph is not null then
    select id into pid from public.participant_people where lower(name)=lower(n) and phone=ph;
    if pid is not null and coalesce((rowdata->>'reuse_match')::boolean,false)=false then
     raise exception '이름과 연락처가 일치하는 기존 참가자가 있습니다. 기존 참가자를 선택해 주세요.';
    end if;
    if pid is null then
     insert into public.participant_people(name,phone) values(n,ph) returning id into pid;
    end if;
   else
    insert into public.participant_people(name,phone) values(n,null) returning id into pid;
   end if;
  end if;
  if exists(select 1 from public.participant_registrations where event_id=p_event and person_id=pid) then
   raise exception '동일 행사에 이미 등록된 참가자가 있습니다.';
  end if;
  insert into public.participant_registrations(event_id,person_id,applied_date,application_status,attendance_status,fee_krw,received_krw,refund_krw,payment_method,paid_date,discovery,application_method,note)
  values(p_event,pid,coalesce(nullif(rowdata->>'applied_date','')::date,(now() at time zone 'Asia/Seoul')::date),
    coalesce(rowdata->>'application_status','applied'),coalesce(rowdata->>'attendance_status','unknown'),
    case when ev.fee_krw=0 then 0 else coalesce((rowdata->>'fee_krw')::integer,ev.fee_krw) end,
    coalesce((rowdata->>'received_krw')::integer,0),coalesce((rowdata->>'refund_krw')::integer,0),
    coalesce(rowdata->>'payment_method',''),nullif(rowdata->>'paid_date','')::date,
    coalesce(rowdata->>'discovery','unknown'),coalesce(rowdata->>'application_method','own'),coalesce(rowdata->>'note',''));
  inserted:=inserted+1;
 end loop;
 return inserted;
end $$;
create or replace function public.participant_bulk_update(p_event uuid,p_ids uuid[],p_action text)
returns integer language plpgsql security invoker set search_path='' as $$
declare changed integer;
begin
 if not exists(select 1 from public.news_admins where user_id=(select auth.uid())) then
  raise exception '관리자 권한이 없습니다.' using errcode='42501';
 end if;
 if cardinality(p_ids) is null or cardinality(p_ids) not between 1 and 200 then raise exception '선택 인원을 확인해 주세요.'; end if;
 if (select count(*) from public.participant_registrations where event_id=p_event and id=any(p_ids))<>cardinality(p_ids) then raise exception '선택한 참가자를 다시 확인해 주세요.'; end if;
 if p_action='confirmed' then
  update public.participant_registrations set application_status='confirmed' where event_id=p_event and id=any(p_ids) and application_status='applied';
 elsif p_action='attended' then
  update public.participant_registrations set attendance_status='attended' where event_id=p_event and id=any(p_ids) and application_status='confirmed';
 elsif p_action='absent' then
  update public.participant_registrations set attendance_status='absent' where event_id=p_event and id=any(p_ids) and application_status='confirmed';
 elsif p_action='paid' then
  update public.participant_registrations set received_krw=fee_krw,paid_date=(now() at time zone 'Asia/Seoul')::date where event_id=p_event and id=any(p_ids) and application_status='confirmed' and fee_krw>received_krw and refund_krw=0;
 else raise exception '지원하지 않는 일괄 처리입니다.';
 end if;
 get diagnostics changed=row_count;
 return changed;
end $$;
notify pgrst,'reload schema';
