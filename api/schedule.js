'use strict';
const {query,ready,send}=require('../lib/core');
const {holidaysForYear,MAX_YEAR}=require('../lib/holidays');
const {linkColumns,postPath}=require('../lib/calendar-news');
const columns='id,event_date,event_end_date,category,event_type,operator_type,category_label,title,start_time,end_time';
const {publicCalendarEnd}=require('../lib/public-calendar-range');
function monthRange(value){
  if(typeof value!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(value))return null;
  const [y,m]=value.split('-').map(Number);
  if(y<2000||y>MAX_YEAR||value<'2026-10')return null;
  const next=new Date(Date.UTC(y,m,1)).toISOString().slice(0,10);
  return {start:value==='2026-10'?'2026-10-22':value+'-01',end:next};
}
module.exports=async(req,res)=>{
  try{
    if(req.method!=='GET')return send(res,405,{error:'허용되지 않은 요청입니다.'});
    if(!ready())return send(res,503,{error:'일정 데이터베이스가 연결되지 않았습니다.'});
    if(typeof req.query?.month==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(req.query.month)&&req.query.month>=publicCalendarEnd().slice(0,7))return send(res,400,{error:'공개 일정은 다음 달까지만 조회할 수 있습니다.'});
    const range=monthRange(req.query?.month);
    if(!range)return send(res,400,{error:'조회할 월을 YYYY-MM 형식으로 입력해 주세요.'});
    const url='/rest/v1/schedule_events?select='+columns+','+linkColumns+
      '&event_date=lt.'+range.end+'&or=(event_date.gte.'+range.start+',event_end_date.gte.'+range.start+')'+
      '&order=event_date.asc,start_time.asc&limit=500';
    const rows=await query(url);
    const items=rows.map(row=>{const {calendar_event_news,...item}=row;return {...item,news_path:postPath(row)};});
    return send(res,200,{month:req.query.month,items:items.filter(e=>e.category!=='exhibition'),exhibitions:items.filter(e=>e.category==='exhibition'),holidays:holidaysForYear(Number(req.query.month.slice(0,4)))});
  }catch(e){
    return send(res,e.status||500,{error:e.status>=500?'일정을 불러오는 중 오류가 발생했습니다.':e.message});
  }
};
