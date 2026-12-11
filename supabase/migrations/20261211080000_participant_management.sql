-- Participant administration, isolated from public NEWS and marketing subscribers.
create table public.participant_events (
 id uuid primary key default gen_random_uuid(),
 news_id uuid references public.news_posts(id) on delete set null,
 source text not null default 'manual' check(source in ('linked','manual')),
 title text not null check(length(btrim(title)) between 1 and 150),
 event_date date not null,
 end_date date check(end_date is null or end_date>=event_date),
 start_time time,
 end_time time,
 event_type text not null default 'other' check(event_type in ('reading','writing','themed','special','other')),
 operator_type text not null default 'studio' check(operator_type in ('studio','rental','other')),
 fee_krw integer not null check(fee_krw between 0 and 10000000),
 capacity integer check(capacity is null or capacity between 1 and 10000),
 status text not null default 'open' check(status in ('open','closed','ended','cancelled')),
 note text not null default '' check(length(note)<=2000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(end_time is null or start_time is null or end_time>start_time or end_date>event_date)
);
create unique index participant_events_news_occurrence on public.participant_events(news_id,event_date,start_time) nulls not distinct where news_id is not null;
create index participant_events_date_idx on public.participant_events(event_date);
create table public.participant_people (
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(btrim(name)) between 1 and 80 and name=btrim(name)),
 phone text check(phone is null or phone ~ '^\+?[0-9]{8,15}$'),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create unique index participant_people_contact_idx on public.participant_people(lower(name),phone) where phone is not null;
create table public.participant_registrations (
 id uuid primary key default gen_random_uuid(),
 event_id uuid not null references public.participant_events(id) on delete restrict,
 person_id uuid not null references public.participant_people(id) on delete restrict,
 applied_date date not null default ((now() at time zone 'Asia/Seoul')::date),
 application_status text not null default 'applied' check(application_status in ('applied','confirmed','waiting','cancelled')),
 attendance_status text not null default 'unknown' check(attendance_status in ('unknown','attended','absent')),
 fee_krw integer not null check(fee_krw between 0 and 10000000),
 received_krw integer not null default 0 check(received_krw between 0 and 10000000),
 refund_krw integer not null default 0 check(refund_krw>=0 and refund_krw<=received_krw),
 payment_method text not null default '' check(payment_method in ('','transfer','card','cash','other')),
 paid_date date,
 discovery text not null default 'unknown' check(discovery in ('unknown','daangn','instagram','threads','naver','google','website','kakao','referral','walkin','other')),
 application_method text not null default 'unknown' check(application_method in ('unknown','sms','phone','dm','daangn','walkin','web','other')),
 note text not null default '' check(length(note)<=2000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(event_id,person_id),
 check(attendance_status='unknown' or application_status='confirmed'),
 check(fee_krw>0 or received_krw=0)
);
create index participant_regs_person_idx on public.participant_registrations(person_id);
create table public.participant_sms_templates (
 id uuid primary key default gen_random_uuid(),
 title text not null check(length(btrim(title)) between 1 and 80),
 body text not null check(length(body) between 1 and 1000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table public.participant_sms_history (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null unique,
 event_id uuid not null references public.participant_events(id) on delete restrict,
 created_by uuid references auth.users(id) on delete set null,
 message text not null check(length(message) between 1 and 1000),
 message_hash text not null,
 target text not null check(target in ('selected','confirmed','paid','unpaid','waiting','all','cancelled')),
 mode text not null check(mode in ('simulation','live')),
 status text not null check(status in ('preparing','simulated','accepted','failed','unknown')),
 recipients jsonb not null check(jsonb_typeof(recipients)='array' and jsonb_array_length(recipients) between 1 and 200),
 provider_summary jsonb,
 created_at timestamptz not null default now(),
 completed_at timestamptz
);
create index participant_sms_event_idx on public.participant_sms_history(event_id,created_at desc);
create index participant_sms_duplicate_idx on public.participant_sms_history(event_id,message_hash);
do $$
declare t text;
begin
 foreach t in array array['participant_events','participant_people','participant_registrations','participant_sms_templates','participant_sms_history'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public, anon, authenticated',t);
  execute format('grant select, insert, update, delete on public.%I to service_role',t);
  if t='participant_sms_history' then
   execute format('grant select on public.%I to authenticated',t);
   execute format('create policy participant_admin_read on public.%I for select to authenticated using (exists(select 1 from public.news_admins where user_id=(select auth.uid())))',t);
  else
   execute format('grant select, insert, update, delete on public.%I to authenticated',t);
   execute format('create policy participant_admin_all on public.%I for all to authenticated using (exists(select 1 from public.news_admins where user_id=(select auth.uid()))) with check (exists(select 1 from public.news_admins where user_id=(select auth.uid())))',t);
  end if;
 end loop;
end $$;
create function public.participant_touch() returns trigger language plpgsql security invoker set search_path='' as $$
begin new.updated_at=now(); return new; end $$;
revoke all on function public.participant_touch() from public,anon,authenticated;
do $$
declare t text;
begin
 foreach t in array array['participant_events','participant_people','participant_registrations','participant_sms_templates'] loop
  execute format('create trigger participant_touch before update on public.%I for each row execute function public.participant_touch()',t);
 end loop;
end $$;
-- Atomic registration, including spreadsheet imports: never match a phone number alone.
create function public.participant_register_batch(p_event uuid,p_rows jsonb)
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
    coalesce(rowdata->>'discovery','unknown'),coalesce(rowdata->>'application_method','unknown'),coalesce(rowdata->>'note',''));
  inserted:=inserted+1;
 end loop;
 return inserted;
end $$;
revoke all on function public.participant_register_batch(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.participant_register_batch(uuid,jsonb) to authenticated;
-- Bulk operations are transactional and event-scoped.
create function public.participant_bulk_update(p_event uuid,p_ids uuid[],p_action text)
returns integer language plpgsql security invoker set search_path='' as $$
declare changed integer;
begin
 if not exists(select 1 from public.news_admins where user_id=(select auth.uid())) then
  raise exception '관리자 권한이 없습니다.' using errcode='42501';
 end if;
 if cardinality(p_ids) is null or cardinality(p_ids) not between 1 and 200 then raise exception '선택 인원을 확인해 주세요.'; end if;
 if (select count(*) from public.participant_registrations where event_id=p_event and id=any(p_ids))<>cardinality(p_ids) then raise exception '선택한 참가자를 다시 확인해 주세요.'; end if;
 if p_action='confirmed' then
  update public.participant_registrations set application_status='confirmed' where event_id=p_event and id=any(p_ids) and application_status in ('applied','waiting');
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
revoke all on function public.participant_bulk_update(uuid,uuid[],text) from public,anon,authenticated;
grant execute on function public.participant_bulk_update(uuid,uuid[],text) to authenticated;
notify pgrst,'reload schema';
