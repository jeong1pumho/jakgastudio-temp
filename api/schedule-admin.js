'use strict';
const {admin,query,send}=require('../lib/core');
const {holidaysForYear,MIN_YEAR,MAX_YEAR}=require('../lib/holidays');
const {cleanHtml}=require('../lib/rich');
const {notify}=require('../lib/indexnow');
const columns='id,event_date,event_end_date,category,event_type,operator_type,category_label,title,start_time,end_time,created_at,updated_at';
const embed=columns+',schedule_event_memos(memo),calendar_event_news(news_post_id)';
const normalize=items=>items.map(({schedule_event_memos:note,calendar_event_news:links,...item})=>{
 const linked=Array.isArray(links)?links[0]:links;
 return {...item,memo:cleanHtml(Array.isArray(note)?note[0]?.memo||'':note?.memo||''),
  news_post_id:linked?.news_post_id||''};
});
const validId=s=>typeof s==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s);
function validDate(s){
  if(typeof s!=='string'||! /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s))return false;
  const d=new Date(s+'T00:00:00Z');
  return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s;
}
function validTime(s){return typeof s==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s);}
function monthRange(value){
  if(typeof value!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(value))return null;
  const [y,m]=value.split('-').map(Number);
  if(y<2000||y>2100||value<'2026-10')return null;
  return {start:value==='2026-10'?'2026-10-22':value+'-01',end:new Date(Date.UTC(y,m,1)).toISOString().slice(0,10)};
}
module.exports=async(req,res)=>{
 try{
  const token=await admin(req);
  if(req.method==='GET'&&req.query?.auto_id){
   const id=req.query.auto_id;
   if(!validId(id))return send(res,400,{error:'일정 번호 오류'});
   const [row]=await query('/rest/v1/studio_event_control?select=news_posts(content)&auto_id=eq.'+id,'GET',undefined,token);
   return send(res,200,{content:cleanHtml(row?.news_posts?.content||'')});
  }
  if(req.method==='GET'){
   if(req.query?.preview_end){
    const start=req.query.preview_start,end=req.query.preview_end;
    if(!validDate(start)||!validDate(end)||end<start||start<'2026-10-22'||end>'2100-12-31')return send(res,400,{error:'전시 기간을 확인해 주세요.'});
    const closures=await query('/rest/v1/schedule_events?select=event_date&category=eq.closure&event_date=gte.'+start+'&event_date=lte.'+end,'GET',undefined,token);
    const dates=new Set(closures.map(row=>row.event_date));
    for(let year=Number(start.slice(0,4));year<=Number(end.slice(0,4));year++){
      if(year>=MIN_YEAR&&year<=MAX_YEAR)for(const day of Object.keys(holidaysForYear(year)))dates.add(day);
    }
    return send(res,200,{excluded:[...dates].filter(day=>day>=start&&day<=end).sort()});
   }
   const range=monthRange(req.query?.month);
   if(!range)return send(res,400,{error:'월을 YYYY-MM 형식으로 선택해 주세요.'});
   const items=await query('/rest/v1/schedule_events?select='+embed+
     '&event_date=lt.'+range.end+'&or=(event_date.gte.'+range.start+',event_end_date.gte.'+range.start+')'+
     '&order=event_date.asc,start_time.asc&limit=500','GET',undefined,token);
   const year=Number(req.query.month.slice(0,4));
   const holidays=year>=MIN_YEAR&&year<=MAX_YEAR?holidaysForYear(year):{};
   const options=await query('/rest/v1/news_posts?select=id,title,event_type,operator_type,event_date_start,status&operator_type=in.(studio,external)&published_at=not.is.null&status=in.(ongoing,ended)&order=created_at.desc&limit=300','GET',undefined,token);
   const normalized=normalize(items);
  const linked=normalized.filter(x=>x.news_post_id);
  if(linked.length){
   const ids=[...new Set(linked.map(x=>x.news_post_id))];
   const controls=await query('/rest/v1/studio_event_control?select=news_id,auto_id&news_id=in.('+ids.join(',')+')','GET',undefined,token);
   for(const item of linked)item.auto=controls.some(c=>c.auto_id===item.id);
  }
  return send(res,200,{items:normalized,month:req.query.month,holidays,news_options:options});
  }
  if(req.method==='DELETE'){
   const id=req.query?.id;
   if(!validId(id))return send(res,400,{error:'잘못된 일정 ID입니다.'});
   const rows=await query('/rest/v1/schedule_events?select=id,category&id=eq.'+id,'GET',undefined,token);
   if(!rows.length)return send(res,404,{error:'일정을 찾을 수 없습니다.'});
   if(rows[0].category==='opening')return send(res,403,{error:'오픈일 기록은 삭제할 수 없습니다.'});
   await query('/rest/v1/schedule_events?id=eq.'+id,'DELETE',undefined,token);
   await notify(req,['/','/calendar']);
   return send(res,200,{ok:true});
  }
  if(req.method!=='POST'&&req.method!=='PATCH')return send(res,405,{error:'허용되지 않은 요청입니다.'});
  const b=req.body||{};
  if(req.method==='PATCH'&&b.memo_only&&validId(b.id)){
   const memo=cleanHtml(String(b.memo||''));
   if(memo.length>30000)return send(res,400,{error:'메모는 30,000자 이내로 작성해 주세요.'});
   const [ctrl]=await query('/rest/v1/studio_event_control?select=news_id&auto_id=eq.'+b.id,'GET',undefined,token);
   if(!ctrl)return send(res,409,{error:'연동 상태가 변경되었습니다.'});
   const rows=await query('/rest/v1/schedule_event_memos?event_id=eq.'+b.id+'&select=event_id','PATCH',{memo,updated_at:new Date().toISOString()},token);
   return rows.length?send(res,200,{ok:true}):send(res,409,{error:'일정이 변경되었습니다.'});
  }
  if(!validDate(b.event_date))return send(res,400,{error:'올바른 일정 날짜를 선택해 주세요.'});
  if(b.event_date<'2026-10-22')return send(res,400,{error:'작가작업실 오픈일(2026-10-22) 이전에는 일정을 등록할 수 없습니다.'});
  if(!['meeting','rental','custom','closure','exhibition'].includes(b.category))return send(res,400,{error:'일정 구분을 선택해 주세요. 자유방문은 자동 계산됩니다.'});
  const title=String(b.title||'').trim();
  if(title.length<1||title.length>150)return send(res,400,{error:'일정 제목은 1~150자로 입력해 주세요.'});
  const category_label=b.category==='custom'?String(b.category_label||'').trim():null;
  if(b.category==='custom'&&(category_label.length<1||category_label.length>50))
   return send(res,400,{error:'추가 구분 이름은 1~50자로 입력해 주세요.'});
  const isClosure=b.category==='closure';
  const exhibition=b.category==='exhibition';
  if(exhibition&&(!validDate(b.event_end_date)||b.event_end_date<b.event_date||b.event_end_date>'2100-12-31'))
   return send(res,400,{error:'종료일은 시작일 이후 또는 같은 날로 선택해 주세요.'});
  if(!isClosure&&!exhibition&&(!validTime(b.start_time)||!validTime(b.end_time)||b.end_time<=b.start_time))
   return send(res,400,{error:'시간을 24시간 형식(HH:MM)으로 입력해 주세요. 종료시간은 시작시간보다 늦어야 합니다.'});
  const memoInput=String(b.memo??'');
  if(memoInput.length>30000)return send(res,400,{error:'메모는 최대 30,000자까지 입력할 수 있습니다.'});
  const memo=cleanHtml(memoInput);
  if(memo.length>30000)return send(res,400,{error:'메모가 너무 깁니다. 서식을 줄여주세요.'});
  const classified=['meeting','rental','exhibition'].includes(b.category);
  if(classified&&(!['reading','writing','exhibition','themed','special'].includes(b.event_type)||!['studio','rental','external'].includes(b.operator_type)||
   b.category!==(b.event_type==='exhibition'?'exhibition':b.operator_type==='rental'?'rental':'meeting')))
   return send(res,400,{error:'콘텐츠 유형과 운영 구분을 확인해 주세요.'});
  const eligible=b.operator_type!=='rental'&&['meeting','custom','exhibition'].includes(b.category);
  const newsPostId=eligible?String(b.news_post_id||'').trim():'';
  if(newsPostId&&!validId(newsPostId))return send(res,400,{error:'모임·행사 연결 ID가 올바르지 않습니다.'});
  if(newsPostId){
   const posts=await query('/rest/v1/news_posts?select=id&id=eq.'+encodeURIComponent(newsPostId)+
    '&operator_type=eq.'+(b.operator_type==='external'&&b.category!=='custom'?'external':'studio')+'&published_at=not.is.null&status=in.(ongoing,ended)&limit=1','GET',undefined,token);
   if(!posts.length)return send(res,400,{error:'공개된 모임·행사 게시물만 연결할 수 있습니다.'});
  }
  const id=req.method==='PATCH'?b.id:null;
  if(req.method==='PATCH'){
   if(!validId(id))return send(res,400,{error:'잘못된 일정 ID입니다.'});
   const rows=await query('/rest/v1/schedule_events?select=id,category&id=eq.'+id,'GET',undefined,token);
   if(!rows.length)return send(res,404,{error:'수정할 일정을 찾을 수 없습니다.'});
   if(rows[0].category==='opening')return send(res,403,{error:'오픈일 기록은 수정할 수 없습니다.'});
  }
  // Atomic insert/update of event + protected memo. DB exclusion guard remains active.
  const payload={p_start_time:isClosure||exhibition?'00:00:00':b.start_time+':00',p_end_time:isClosure||exhibition?'24:00:00':b.end_time+':00',p_event_end_date:exhibition?b.event_end_date:null};
  const data={id:id||null,event_date:b.event_date,event_end_date:payload.p_event_end_date,category:b.category,category_label,title,memo,
    start_time:payload.p_start_time,end_time:payload.p_end_time,event_type:classified?b.event_type:null,operator_type:classified?b.operator_type:null,news_post_id:newsPostId||null};
  if(id&&b.operator_type==='rental'&&b.keep_rental_link){
   const [link]=await query('/rest/v1/calendar_event_news?select=news_post_id&event_id=eq.'+id,'GET',undefined,token);
   data.news_post_id=link?.news_post_id||null;
  }
  const savedId=await query('/rest/v1/rpc/save_classified_event','POST',{p_data:data},token);
  await notify(req,['/','/calendar']);
  return send(res,req.method==='POST'?201:200,{item:{id:savedId,event_end_date:payload.p_event_end_date,event_date:b.event_date,category:b.category,category_label,title,start_time:payload.p_start_time,end_time:payload.p_end_time,memo,news_post_id:newsPostId}});

 }catch(e){
  if(e.status===409)return send(res,409,{error:'이미 등록된 일정과 시간이 겹칩니다. 다른 시간으로 수정해 주세요.'});
  return send(res,e.status||500,{error:e.status>=500?'일정 처리 중 서버 오류가 발생했습니다.':e.message});
 }
};
