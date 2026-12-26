const {root,key,ready,query,send,admin,selected}=require('../lib/core');
const {cleanHtml}=require('../lib/rich');
const {notify}=require('../lib/indexnow');
const {managed}=require('../lib/cms-image');
const MAX_PHOTOS=20;
// The optional calendar plan is validated separately.
function validCalendarDate(value){
 if(typeof value!=='string'||!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value))return false;
 const d=new Date(value+'T00:00:00.000Z');
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value;
}
module.exports=async(req,res)=>{try{
 if(req.query?.action==='participants')return require('../lib/participant-admin')(req,res);
 if(req.query?.action==='analytics')return require('../lib/site-analytics')(req,res);
 if(req.query?.action==='visit-analytics')return require('../lib/visit-analytics')(req,res);
 if(req.query?.action==='clarity-collect')return require('../lib/clarity-collect')(req,res);
 if(req.method==='GET'&&req.query.action==='config')return send(res,200,{configured:ready(),url:root(),key:key(),maxPhotos:MAX_PHOTOS});
 if(req.method==='POST'&&req.body?.action==='refresh'){
  const refreshToken=req.body.refresh_token;
  if(typeof refreshToken!=='string'||!refreshToken||refreshToken.length>4096)
   return send(res,400,{error:'유효한 로그인 세션이 필요합니다.'});
  let data;
  try{
   data=await query('/auth/v1/token?grant_type=refresh_token','POST',{refresh_token:refreshToken});
  }catch(error){
   if([400,401,403].includes(error.status))return send(res,401,{error:'다시 로그인해 주세요.'});
   throw error;
  }
  if(!data?.access_token||!data.refresh_token)
   return send(res,502,{error:'로그인 세션을 갱신하지 못했습니다.'});
  await admin({headers:{authorization:'Bearer '+data.access_token}});
  return send(res,200,{token:data.access_token,expires_in:data.expires_in,refresh_token:data.refresh_token});
 }
 if(req.method==='POST'&&req.body?.action==='login'){
  const data=await query('/auth/v1/token?grant_type=password','POST',{email:req.body.email,password:req.body.password});
  const token=data?.access_token;await admin({headers:{authorization:'Bearer '+token}});
  return send(res,200,{token,expires_in:data.expires_in,refresh_token:data.refresh_token});
 }
 const token=await admin(req);
 if(req.method==='POST'&&req.query.action==='cleanup-news-upload'){
  if(root()!=='https://qrbavxempotptnmflqoq.supabase.co'||process.env.TEST_NEWS_CLEANUP_ENABLED!=='true'){
   return send(res,403,{error:'테스트 사진 정리가 활성화되지 않았습니다.'});
  }
  const [job]=await query('/rest/v1/rpc/claim_test_news_upload_cleanup','POST',{},token);
  if(!job)return send(res,200,{status:'empty'});
  await fetch(root()+'/storage/v1/object/news-media',{
   method:'DELETE',headers:{apikey:key(),Authorization:'Bearer '+token,'Content-Type':'application/json'},
   body:JSON.stringify({prefixes:[job.name]}),signal:AbortSignal.timeout(20000)
  }).catch(()=>null);
  const cleared=await query('/rest/v1/rpc/finish_test_news_upload_cleanup','POST',job,token);
  return send(res,cleared?200:503,{status:cleared?'cleared':'retry'});
 }
 if(req.method==='POST'&&req.query.action==='register-news-upload'){
  if(root()!=='https://qrbavxempotptnmflqoq.supabase.co')return send(res,403,{error:'테스트 저장소에서만 등록할 수 있습니다.'});
  const name=req.body?.name;
  if(typeof name!=='string'||!/^posts\/tracked-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/.test(name)){
   return send(res,400,{error:'사진 경로가 올바르지 않습니다.'});
  }
  const registered='/rest/v1/test_news_uploads?select=object_name';
  try{await query(registered,'POST',{object_name:name},token);}
  catch(error){
   if(error.status!==409)throw error;
   const existing=await query(registered+'&object_name=eq.'+encodeURIComponent(name),'GET',undefined,token);
   if(!existing.length)throw error;
  }
  return send(res,200,{registered:true});
 }
 if(req.method==='GET'&&req.query.action==='media-inventory'){
  if(root()!=='https://qrbavxempotptnmflqoq.supabase.co')return send(res,403,{error:'테스트 저장소에서만 확인할 수 있습니다.'});
  const buckets=await query('/rest/v1/test_media_inventory?select=*&order=bucket_id','GET',undefined,token);
  return send(res,200,{buckets});
 }
 if(req.method==='GET'){
  const refunds=await query('/rest/v1/rpc/studio_refund_summary','POST',{},token);
  if(req.query?.action==='refunds')return send(res,200,{refunds});
  const items=[];
  for(let offset=0;offset<10000;offset+=200){
   const page=await query('/rest/v1/news_posts?select='+selected+',studio_event_control(auto_id,cancelled,reason,archive,cancelled_at),calendar_event_news(schedule_events(id,title,event_date,event_end_date,category,start_time,end_time,updated_at))&order=updated_at.desc&limit=200&offset='+offset,'GET',undefined,token);
   items.push(...page);if(page.length<200)break;
  }
  for(const item of items){
   const meta=item.studio_event_control;
   item.control=(Array.isArray(meta)?meta[0]:meta)||{};
   delete item.studio_event_control;
   item.display_status=item.status;
   if(item.control.cancelled)item.status='cancelled';
  }
  return send(res,200,{items,refunds});
 }
 if(['POST','PATCH'].includes(req.method)){
  const b=req.body||{};const title=String(b.title||'').trim();
  if(title.length<2||title.length>150)return send(res,400,{error:'제목은 2~150자'});
  const content=cleanHtml(String(b.content||'').slice(0,100000));
  if(content.length>60000)return send(res,400,{error:'본문 길이를 줄여주세요'});
  const images=b.images||[];
  if(!Array.isArray(images)||images.length>MAX_PHOTOS)return send(res,400,{error:'사진은 최대 20장입니다'});
  const prefix=root()+'/storage/v1/object/public/news-media/';
  if(!images.every(x=>managed(x,'news')||typeof x==='string'&&x.startsWith(prefix)&&x.length<1000))return send(res,400,{error:'허용되지 않은 사진 주소'});
  const slug=String(b.slug||('news-'+Date.now())).toLowerCase().trim();
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))return send(res,400,{error:'URL 주소 오류'});
  const status=String(b.status||'ongoing');
  if(!['ongoing','ended','cancelled'].includes(status))return send(res,400,{error:'게시 상태 오류'});
  const mode=String(b.date_mode||'none');
  if(!['none','day','range'].includes(mode))return send(res,400,{error:'날짜 유형이 올바르지 않습니다.'});
  const event_date_start=mode==='none'?null:b.event_date_start;
  const event_date_end=mode==='range'?b.event_date_end:null;
  if(mode!=='none'&&!validCalendarDate(event_date_start))return send(res,400,{error:'올바른 날짜를 입력해 주세요.'});
  if(mode==='range'&&(!validCalendarDate(event_date_end)||event_date_end<event_date_start))
    return send(res,400,{error:'종료일은 시작일 이후여야 합니다.'});
  const event_type=String(b.event_type||'').trim();
  const operator_type=String(b.operator_type||'').trim();
  const external_organizer=operator_type==='rental'?String(b.external_organizer||'').trim():null;
  if(!['reading','writing','exhibition','themed','special'].includes(event_type))
   return send(res,400,{error:'콘텐츠 유형을 선택해 주세요.'});
  if(!['studio','rental','external'].includes(operator_type))
   return send(res,400,{error:'운영 구분을 선택해 주세요.'});
  if(operator_type==='rental'&&(!external_organizer||external_organizer.length>160))
   return send(res,400,{error:'대관 행사 주최자 이름을 1~160자로 입력해 주세요.'});
  const cover_index=images.length?Math.max(0,Math.min(images.length-1,Number(b.cover_index)||0)):0;
  const post={slug,title,content,images,cover_index,status,sort_order:Number(b.sort_order)||0,event_date_start,event_date_end,event_type,operator_type,external_organizer};
  if(Object.hasOwn(b,'price_krw')){
   if(b.price_krw!==null&&(!Number.isInteger(b.price_krw)||b.price_krw<0||b.price_krw>10000000))
    return send(res,400,{error:'1인 참가비를 확인해 주세요.'});
   post.price_krw=b.price_krw;
  }
  const plan=b.calendar;
  if(!b.workflow_version||b.workflow_version!==2)return send(res,400,{error:'업데이트된 화면에서 다시 등록해 주세요.'});
  if(plan){
   if(typeof plan!=='object'||Array.isArray(plan)||!['save','remove'].includes(plan.action)||(!b.id&&plan.id)|| (plan.action!=='save'&&!plan.id))return send(res,400,{error:'잘못된 일정 요청입니다.'});
   if(plan.action==='save'){
    if(typeof plan.title!=='string'||!plan.title.trim()||plan.title.length>150)return send(res,400,{error:'캘린더 제목을 확인해 주세요.'});
    if(!validCalendarDate(plan.day)||event_date_start&&(!event_date_end||event_type==='exhibition')&&plan.day!==event_date_start)return send(res,400,{error:'일정 날짜를 선택해 주세요.'});
    const time=/^([01]\d|2[0-3]):[0-5]\d$/;
    if(event_type!=='exhibition'&&(!time.test(plan.start)||!time.test(plan.end)||plan.start>=plan.end))return send(res,400,{error:'시작·종료 시간을 확인해 주세요.'});
   }
  }
  const workflow={...(plan||{action:'none'}),news_version:b.news_version||null,cancelled:status==='cancelled',visible:b.show_ended!==false,reason:String(b.reason||'').trim().slice(0,2000)};
  const withCalendar=id=>query('/rest/v1/rpc/save_news_calendar','POST',{p_id:id,p_post:post,p_plan:workflow},token);
  if(req.method==='PATCH'){
   if(!/^[a-f0-9-]{36}$/i.test(b.id||''))return send(res,400,{error:'ID 오류'});
   const rows=await query('/rest/v1/news_posts?select=id,published_at,slug&id=eq.'+encodeURIComponent(b.id),'GET',undefined,token);
   if(!rows?.length)return send(res,404,{error:'게시물을 찾을 수 없음'});
   if(status==='ongoing'&&!rows[0].published_at)post.published_at=new Date().toISOString();
   const updated=await withCalendar(b.id);
   if(updated[0]?.published_at){
    const changed=['/','/news','/news/'+updated[0].slug];
    if(rows[0]?.published_at&&rows[0].slug&&rows[0].slug!==updated[0].slug)changed.push('/news/'+rows[0].slug);
    await notify(req,changed);
   }
   return send(res,200,{item:updated[0]});
  }
  post.published_at=new Date().toISOString();
  const added=await withCalendar(null);
  if(added[0]?.published_at)await notify(req,['/','/news','/news/'+added[0].slug]);
  return send(res,201,{item:added[0]});
 }
 if(req.method==='DELETE'){
  const id=req.query.id;if(!/^[a-f0-9-]{36}$/i.test(id||''))return send(res,400,{error:'ID 오류'});
  const removed=await query('/rest/v1/news_posts?select=slug,published_at&id=eq.'+encodeURIComponent(id),'GET',undefined,token);
  if(!req.query.version)return send(res,400,{error:'새로고침 후 삭제해 주세요.'});
  await query('/rest/v1/rpc/save_news_calendar','POST',{p_id:id,p_post:null,p_plan:{action:'delete_post',news_version:req.query.version}},token);
  if(removed[0]?.published_at&&removed[0]?.slug)await notify(req,['/','/news','/news/'+removed[0].slug]);
  return send(res,200,{ok:true});
 }
 return send(res,405,{error:'Method not allowed'});
}catch(e){if(/schedule_events.*excl|exclusion constraint|conflicting key/i.test(e.message))return send(res,409,{error:'기존 일정과 시간이 겹칩니다. 날짜와 시간을 변경해 주세요.'});
return send(res,e.status||500,{error:e.status>=500?'서버 오류가 발생했습니다.':e.message})}};
