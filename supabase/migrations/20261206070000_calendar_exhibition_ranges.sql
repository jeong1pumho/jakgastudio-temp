alter table public.schedule_events
  add column event_end_date date,
  drop constraint schedule_events_category_check,
  add constraint schedule_events_category_check check (category in ('meeting','rental','closure','opening','custom','exhibition')),
  add constraint schedule_exhibition_dates check (
    (category = 'exhibition' and event_end_date is not null and event_end_date >= event_date and start_time = '00:00' and end_time = '24:00')
    or (category <> 'exhibition' and event_end_date is null)
  ),
  drop constraint schedule_no_time_overlap,
  add constraint schedule_no_time_overlap exclude using gist
    (tsrange(event_date + start_time,event_date + end_time,'[)') with &&) where (category <> 'exhibition');

create function public.save_calendar_period(p_id uuid,p_event_date date,p_event_end_date date,p_category text,
 p_category_label text,p_title text,p_start_time time,p_end_time time,p_memo text,p_news_post_id uuid)
returns uuid language plpgsql security invoker set search_path='' as $$
declare saved uuid;
begin
 if not exists(select 1 from public.news_admins where user_id=(select auth.uid())) or p_category='opening' then
  raise insufficient_privilege;
 end if;
 if p_news_post_id is not null then
  perform 1 from public.news_posts where id=p_news_post_id and operator_type='studio' and published_at is not null and status in ('ongoing','ended') for share;
  if not found or p_category not in ('meeting','custom','exhibition') then raise exception '연결할 수 없는 게시물입니다.' using errcode='22023'; end if;
 end if;
 if p_id is null then
  insert into public.schedule_events(event_date,event_end_date,category,category_label,title,start_time,end_time)
  values(p_event_date,p_event_end_date,p_category,p_category_label,p_title,p_start_time,p_end_time) returning id into saved;
 else
  update public.schedule_events set event_date=p_event_date,event_end_date=p_event_end_date,category=p_category,
    category_label=p_category_label,title=p_title,start_time=p_start_time,end_time=p_end_time,updated_at=now()
    where id=p_id and category<>'opening' returning id into saved;
  if not found then raise no_data_found; end if;
 end if;
 insert into public.schedule_event_memos(event_id,memo) values(saved,coalesce(p_memo,''))
 on conflict(event_id) do update set memo=excluded.memo,updated_at=now();
 if p_news_post_id is null then
  delete from public.calendar_event_news where event_id=saved;
 else
  insert into public.calendar_event_news(event_id,news_post_id) values(saved,p_news_post_id)
  on conflict(event_id) do update set news_post_id=excluded.news_post_id,updated_at=now(),
   price_krw=case when calendar_event_news.news_post_id=excluded.news_post_id then calendar_event_news.price_krw end;
 end if;
 return saved;
end $$;
revoke all on function public.save_calendar_period(uuid,date,date,text,text,text,time,time,text,uuid) from public,anon;
grant execute on function public.save_calendar_period(uuid,date,date,text,text,text,time,time,text,uuid) to authenticated;
alter policy calendar_event_news_public_read on public.calendar_event_news using (
 exists(select 1 from public.schedule_events e where e.id=event_id and e.category in ('meeting','custom','exhibition'))
 and exists(select 1 from public.news_posts n where n.id=news_post_id and n.operator_type='studio' and n.status in ('ongoing','ended') and n.published_at is not null)
);
