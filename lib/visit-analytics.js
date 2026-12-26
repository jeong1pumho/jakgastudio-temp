'use strict';
const {admin,query,send}=require('./core');
const host=process.env.SUPABASE_URL?.includes('qrbavxempotptnmflqoq.supabase.co')?'jakgastudio-temp.vercel.app':'www.jakgastudio.com';
const permitted=/^\/(?:$|news(?:\/[a-z0-9-]{1,90})?|books(?:\/[a-z0-9-]{1,90})?|calendar(?:\/events\/[a-f0-9-]{36})?|programs(?:\/[a-z0-9-]{1,90})?|space|visit)$/i;
const knownPath=/^\/(?:|space|visit|calendar|news(?:\/news-\d{1,18})?|books(?:\/[a-f0-9-]{36})?|programs(?:\/(?:bookstore|book-club|writing-class|space-rental|event-planning))?)$/;
function publicPath(path){return knownPath.test(path)?path:'/'+path.split('/')[1]}
function visitLocation(headers){
 const region=String(headers['x-vercel-ip-country-region']||'').trim().toUpperCase();
 let city='';
 try{
  const decoded=decodeURIComponent(String(headers['x-vercel-ip-city']||'')).normalize('NFC').trim();
  if (/^\p{L}[\p{L}\p{M}\p{N} .’'()-]{0,63}$/u.test(decoded)) city=decoded;
 }catch(error){
  if (!(error instanceof URIError)) throw error;
 }
 return ['geo1',/^[A-Z0-9]{1,3}$/.test(region)?region:'',city];
}
function classifyUA(value){
 const ua=typeof value==='string'?value:'';
 const providers=[['Google',/\b(?:Googlebot|GoogleOther|Google-InspectionTool|AdsBot-Google)\b/i],['Naver',/\b(?:Yeti|NaverBot)\b/i],['Microsoft',/\b(?:bingbot|BingPreview|msnbot)\b/i],['Meta',/\b(?:facebookexternalhit|Facebot|meta-externalagent|meta-externalfetcher|meta-webindexer)\b/i],['OpenAI',/\b(?:GPTBot|OAI-SearchBot|ChatGPT-User)\b/i],['Anthropic',/\b(?:ClaudeBot|Claude-SearchBot|Claude-User|anthropic-ai)\b/i]];
 for(const [provider,pattern] of providers)if(pattern.test(ua))return ['bot',provider,'declared_crawler'];
 if(/\b(?:crawler|spider|bot)(?:\/|[\s;)]|$)/i.test(ua))return ['bot','Other','declared_crawler'];
 if(/\b(?:HeadlessChrome|PhantomJS|Selenium|Playwright|Puppeteer|curl|wget|python-requests|Go-http-client|node-fetch|undici|axios)\b/i.test(ua))return ['suspected_bot','','automation_ua'];
 if(/\bMozilla\/5\.0\b/i.test(ua)&&/\b(?:Chrome|CriOS|Firefox|FxiOS|Safari|Edg|SamsungBrowser|FBAV|Instagram)\b/i.test(ua))return ['human','','browser_ua'];
 return ['unknown','','insufficient_ua'];
}
function splitReportRows(report){
 const counts=[],classifiedCounts=[],scopedCounts=[];
 const num=v=>{const n=Number(v);if(!Number.isSafeInteger(n)||n<0)throw Error('Invalid aggregate count');return n};
 for(const r of report){
  const {day,kind,path,detail}=r,base={day,kind,path,detail},total=num(r.event_count);
  if(!Array.isArray(r.classified))throw Error('Missing classifications');
  counts.push({...base,event_count:total});
  let classified=0,excluded=0;
  for(const c of r.classified){
   const n=num(c.event_count);
   if(!['human','unknown','bot','suspected_bot'].includes(c.traffic_type))throw Error('Unknown traffic classification');
   classified+=n;classifiedCounts.push({...base,...c,event_count:n});
   if(['bot','suspected_bot'].includes(c.traffic_type)&&n){excluded+=n;scopedCounts.push({...base,event_count:n,traffic_type:c.traffic_type,bot_provider:c.bot_provider||'',detection_reason:c.detection_reason});}
  }
  if(classified>total)throw Error('Inconsistent aggregate snapshot');
  const reviewed=num(r.reviewed_count||0);
  if(reviewed&&(!r.case_code||kind!=='page_view'||detail.split('|')[5]!=='start'))throw Error('Invalid reviewed incident');
  // A reviewed historical exclusion can only subtract the residual without a recorded classification.
  // No classified event can be deducted twice.
  const n=Math.min(reviewed,total-classified);
  if(n){excluded+=n;scopedCounts.push({...base,event_count:n,traffic_type:'suspected_bot',bot_provider:'',detection_reason:'reviewed_anomaly',case_code:r.case_code,reason:r.reason});}
  if(total>excluded)scopedCounts.push({...base,event_count:total-excluded,traffic_type:'normal'});
 }
 return {counts,classifiedCounts,scopedCounts};
}
async function all(path,token){
 const result=[];for(let offset=0;;offset+=500){
  const list=await query(path+(path.includes('?')?'&':'?')+'limit=500&offset='+offset,'GET',undefined,token);
  if(!Array.isArray(list))throw Error('Unexpected report response');result.push(...list);if(list.length<500)break;
 }return result;
}
module.exports=async(req,res)=>{
 try{
  if(req.headers.host!==host)return send(res,404,{error:'Not found'});
  if(req.method==='GET'&&req.query?.config==='2'){
   return send(res,200,{ga:null,clarity:null});
  }
  if(req.method==='GET'&&req.query?.config==='1'){
   return send(res,200,{projectId:null});
  }
  if(req.method==='POST'){
   if(/(?:^|;\s*)jakgastudio_analytics_excluded_v1=1(?:;|$)/.test(req.headers.cookie||''))return send(res,202,{ok:true});
   if(req.headers.origin&&req.headers.origin!=='https://'+host)return send(res,403,{error:'Origin blocked'});
   if(!['same-origin','none',undefined].includes(req.headers['sec-fetch-site']))return send(res,403,{error:'Request blocked'});
   if(Number(req.headers['content-length'])>1400)return send(res,413,{error:'Too large'});
   const secret=process.env.VISIT_ANALYTICS_INGEST_SECRET;
   if(!secret)return send(res,503,{error:'Not configured'});
   const b=req.body||{};
   const sources=new Set(['직접·확인 불가','Kakao','직접 방문','사이트 내부','기타 외부','출처 미확인','Google','Naver','NaverSearch','NaverPlace','NaverBlog','Daangn','Instagram','Threads','naver','google','instagram','threads','kakao']);
   const clicks=new Set(['문자 클릭','문자 신청 완료','전화 클릭','이메일 클릭','길찾기 클릭','내부 링크 클릭','문자 신청 열기','캘린더 날짜']);
   const route=typeof b.detail==='string'?b.detail.split('|'):[];
   const levels=new Set(['0','10','30','60','120','300','600']);
   const prior=route[2]?route[2].split(','):[];
   const validRoute=route.length===4&&route[0]==='route'&&sources.has(route[1])&&levels.has(route[3])&&prior.length<=8&&prior.every(step=>{
    const [path,level,...extra]=step.split('~');
    return !extra.length&&knownPath.test(path)&&levels.has(level);
   });
   if((b.kind==='page_view'&&!sources.has(b.detail))||(b.kind==='click'&&!clicks.has(b.detail)&&!(typeof b.detail==='string'&&/^(메뉴|링크) /.test(b.detail)&&permitted.test(b.detail.slice(3))))||(b.kind==='transition'&&!validRoute&&!permitted.test(b.detail)))return send(res,400,{error:'Invalid analytics detail'});
   if(!['page_view','click','transition'].includes(b.kind)||typeof b.path!=='string'||!permitted.test(b.path)
    ||typeof b.detail!=='string'||b.detail.length<1||b.detail.length>160||/[?#<>\x00-\x1f]/.test(b.detail))
    return send(res,400,{error:'Invalid event'});
   let detail=b.kind==='transition'&&!validRoute?publicPath(b.detail):b.detail;
   if(b.kind==='click'&&/^(메뉴|링크) /.test(detail))detail=detail.slice(0,3)+publicPath(detail.slice(3));
   if(b.kind==='click'&&sources.has(b.entry))detail+='|'+b.entry;
   if(b.kind==='page_view'){
    const campaign=b.campaign||'';
    if(typeof campaign!=='string'||campaign&&!/^(?:booknight|jangsakkunclub|readingclub|bookclub|writing|rental|studio)(?:-20\d{4})?(?:\/(?:feed|story|reel|profile|post|poster)(?:-[1-9]\d?)?)?$/.test(campaign))return send(res,400,{error:'Invalid campaign'});
    const hour=String((new Date().getUTCHours()+9)%24).padStart(2,'0');
    const platform=req.headers['sec-ch-ua-mobile'];
    const ua=String(req.headers['user-agent']||'');
    const device=/iPad|Tablet|Android(?!.*Mobile)/i.test(ua)?'태블릿':platform==='?1'||/Mobile|iPhone/i.test(ua)?'모바일':platform==='?0'||/Windows NT|Macintosh|X11|CrOS/i.test(ua)?'PC':'미확인';
    const country=req.headers['x-vercel-ip-country']||'';
    const visit=['start','continue'].includes(b.visit)?b.visit:'unknown';
    const dimensions=[detail,hour,campaign,/^[A-Z]{2}$/.test(country)?country:'미확인',device,visit];
    if(visit==='start')dimensions.push(...visitLocation(req.headers));
    detail=dimensions.join('|');
   }
   const [trafficType,botProvider,reason]=classifyUA(req.headers['user-agent']);
   await query('/rest/v1/rpc/record_visit_classified','POST',{p_secret:secret,p_kind:b.kind,p_path:publicPath(b.path),p_detail:detail,p_traffic_type:trafficType,p_bot_provider:botProvider,p_detection_reason:reason});
   return send(res,202,{ok:true});
  }
  if(req.method!=='GET')return send(res,405,{error:'Method not allowed'});
  const jwt=await admin(req);
  const validDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
  const today=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
  const section=req.query?.views;
  if(section!==undefined){
   if(!['books','news'].includes(section))return send(res,400,{error:'잘못된 조회 구분입니다.'});
   const rows=await all('/rest/v1/visit_report_counts?select=day,kind,path,detail,event_count,classified,reviewed_count,case_code,reason&kind=eq.page_view&path=like./'+section+'/*&day=lte.'+today+'&order=day.desc,kind,path,detail',jwt);
   const views=Object.create(null);
   const end=Date.parse(today);
   for(const r of splitReportRows(rows).scopedCounts){
    if(r.traffic_type!=='normal'||!r.path.startsWith('/'+section+'/'))continue;
    const key=r.path.slice(section.length+2);
    const v=views[key]??={total:0,1:0,3:0,7:0,30:0};
    v.total+=r.event_count;
    const age=(end-Date.parse(r.day))/86400000;
    for(const n of [1,3,7,30])if(age>=0&&age<n)v[n]+=r.event_count;
   }
   return send(res,200,{section,views});
  }
  const {from:requestedFrom,to:requestedTo,range}=req.query||{};
  let filter='';
  if(range==='all'){
   if(requestedFrom!==undefined||requestedTo!==undefined)return send(res,400,{error:'조회 기간이 올바르지 않습니다.'});
   filter='&day=lte.'+today;
  }else if(requestedFrom!==undefined||requestedTo!==undefined){
   if(!validDate(requestedFrom)||!validDate(requestedTo)||requestedFrom>requestedTo||requestedTo>today)return send(res,400,{error:'조회 기간이 올바르지 않습니다.'});
   filter='&day=gte.'+requestedFrom+'&day=lte.'+requestedTo;
  }else{
   if(range!==undefined)return send(res,400,{error:'조회 기간이 올바르지 않습니다.'});
   filter='&day=gte.'+new Date(Date.now()-65*86400000).toISOString().slice(0,10);
  }
  const [report,posts,books]=await Promise.all([
   all('/rest/v1/visit_report_counts?select=day,kind,path,detail,event_count,classified,reviewed_count,case_code,reason'+filter+'&order=day.desc,kind,path,detail',jwt),
   all('/rest/v1/news_posts?select=slug,title&published_at=not.is.null&order=slug',jwt),
   all('/rest/v1/recommended_books?select=id,title&published=eq.true&order=id',jwt)
  ]);
  return send(res,200,{status:'ready',...splitReportRows(report),titles:Object.fromEntries([...posts.map(x=>['/news/'+x.slug,x.title]),...books.map(x=>['/books/'+x.id,x.title])])});
 }catch(e){return send(res,[401,403].includes(e.status)?e.status:502,{error:[401,403].includes(e.status)?e.message:'방문 통계를 불러오지 못했습니다.'});}
};
