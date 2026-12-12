(() => {
 'use strict';
 const $=id=>document.getElementById(id);
 const session=window.JAKAdminSession;
 const dateFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'});
 const dateKey=value=>{
  const parts=Object.fromEntries(dateFormat.formatToParts(value).map(part=>[part.type,part.value]));
  return parts.year+'-'+parts.month+'-'+parts.day;
 };
 const smsProject=location.hostname==='jakgastudio-temp.vercel.app'?'qrbavxempotptnmflqoq':'dolgltddpnxzwlqigtjw';
 const smsStatus='https://'+smsProject+'.supabase.co/functions/v1/studio-sms-news';
 let generation=0;
 const EXCLUDE_KEY='jakgastudio.analytics-excluded.v1';
 const EXCLUSION_COOKIE='jakgastudio_analytics_excluded_v1';
 function cookieState(){
  const match=document.cookie.split(';').map(x=>x.trim()).find(x=>x.startsWith(EXCLUSION_COOKIE+'='));
  const value=match?.slice(EXCLUSION_COOKIE.length+1);
  return value==='1'||value==='0'?value:null;
 }
 function setExclusionCookie(value){
  const shared=location.hostname==='jakgastudio.com'||location.hostname==='www.jakgastudio.com';
  document.cookie=EXCLUSION_COOKIE+'='+value+'; Path=/; Max-Age=31536000; SameSite=Lax; Secure'+(shared?'; Domain=jakgastudio.com':'');
  return cookieState()===value;
 }
 function isExcluded(){
  const cookie=cookieState();
  if(cookie!==null)return cookie==='1';
  const local=localStorage.getItem(EXCLUDE_KEY);
  if(local==='1')setExclusionCookie('1');
  return local==='1';
 }
 function enforceAdminExclusion(){
  try{
   localStorage.setItem(EXCLUDE_KEY,'1');
   if(!setExclusionCookie('1'))throw Error('cookie blocked');
   renderPreference();
  }catch{
   $('traffic-preference-status').textContent='관리자 자동 제외 설정을 저장하지 못했습니다. 브라우저 쿠키·사이트 데이터 허용 설정을 확인해 주세요.';
  }
 }
 function renderPreference(){
  try{
   const excluded=isExcluded();
   $('traffic-exclude').textContent=excluded?'방문 집계 다시 허용':'이 브라우저 방문 집계 제외';
   $('traffic-exclude').setAttribute('aria-pressed',String(excluded));
   $('traffic-preference-status').textContent=excluded?'이 브라우저: 방문 집계 제외 중':'이 브라우저: 방문 집계 허용 중';
  }catch{
   $('traffic-preference-status').textContent='브라우저 저장소에 접근할 수 없어 설정을 확인할 수 없습니다.';
   $('traffic-exclude').disabled=true;
  }
 }
 $('traffic-exclude').addEventListener('click',()=>{
  try{
   const next=isExcluded()?'0':'1';
   localStorage.setItem(EXCLUDE_KEY,next);
   if(localStorage.getItem(EXCLUDE_KEY)!==next||!setExclusionCookie(next))throw Error('저장 실패');
   renderPreference();
  }catch{
   $('traffic-preference-status').textContent='설정을 저장하지 못했습니다. 브라우저의 사이트 데이터 허용 설정을 확인해 주세요.';
  }
 });
 window.addEventListener('storage',event=>{
  if(event.key===EXCLUDE_KEY||event.key===null)renderPreference();
 });
 renderPreference();

 async function request(url,token,body){
  const headers={};
  if(token)headers.Authorization='Bearer '+token;
  if(body)headers['Content-Type']='application/json';
  const response=await fetch(url,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined,cache:'no-store'});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw Object.assign(Error(data.error||'정보를 불러오지 못했습니다.'),{status:response.status});
  return data;
 }

 function normalTrafficSummary(data,today){
 if(!Array.isArray(data.scopedCounts))throw Error('방문 유형별 집계 응답 오류');
 const result={visits:0,click:0};
 for(const r of data.scopedCounts){
  if(r.day!==today||r.traffic_type!=='normal')continue;
  const key=r.kind==='click'?'click':r.kind==='page_view'&&String(r.detail||'').split('|')[5]==='start'?'visits':null;
  if(!key)continue;
  const n=Number(r.event_count);if(!Number.isSafeInteger(n)||n<0)throw Error('방문 집계 오류');result[key]+=n;
 }
 return result;
}
 function render(id,summary,lines=[]){
  $(id).querySelector('p').textContent=summary;
  $(id).querySelector('ul').replaceChildren(...lines.map(line=>{
   const li=document.createElement('li');
   li.textContent=line;
   return li;
  }));
 }
 function show(signedIn){
  $('login').hidden=signedIn;
  $('dashboard').hidden=!signedIn;if(!signedIn){$('refundAlert').hidden=true;$('refundAlert').replaceChildren();}
  $('logout').hidden=!signedIn;
 }
 async function refreshRefunds(token,run){
  const box=$('refundAlert');
  try{
   const data=await request('/api/admin?action=refunds',token);
   if(run!==generation)return;
   const rows=data.refunds.filter(r=>r.due>0),sum=k=>rows.reduce((a,r)=>a+Number(r[k]),0);
   box.replaceChildren();box.hidden=!rows.length;if(!rows.length)return;
   const h=document.createElement('h2');h.textContent='미환불 '+sum('pending')+'건 · '+sum('due').toLocaleString('ko-KR')+'원';
   const list=document.createElement('ul');
   for(const row of rows){
    const li=document.createElement('li'),a=document.createElement('a');
    a.href='/admin/participants.html?event='+row.event_id;
    a.textContent=row.title+' · '+({open:'모집 중',closed:'모집 마감',ended:'종료',cancelled:'취소'}[row.status])+' · '+row.pending+'건 · '+Number(row.due).toLocaleString('ko-KR')+'원';
    li.appendChild(a);list.appendChild(li);
   }
   const link=document.createElement('a');link.href='/admin/participants.html?refunds=1';link.textContent='전체 '+rows.length+'개 행사 미환불 내역 확인 →';
   box.append(h,list,link);
  }catch{if(run===generation){box.hidden=false;box.textContent='환불 현황을 조회하지 못했습니다. 새로고침해 주세요.';}}
 }
 window.addEventListener('focus',()=>{if(!$('dashboard').hidden)session.token().then(t=>refreshRefunds(t,generation)).catch(()=>{});});
 async function load(){
  const run=++generation;
  $('reload').disabled=true;
  $('message').textContent='';
  try{
   const token=await session.token();
   if(run!==generation)return;
   show(true);refreshRefunds(token,run);
   const today=dateKey(new Date());
   const month=today.slice(0,7);
   const cards={
    traffic:async()=>{
     const data=await request('/api/visit-analytics?from='+today+'&to='+today,token);
     if(run===generation)enforceAdminExclusion();
     const counts=normalTrafficSummary(data,today);
     return ['오늘 총 방문 '+counts.visits+'건',['버튼·링크 클릭 '+counts.click+'회','한국 시간 기준 · 일반 방문 집계']];
    },
    calendar:async()=>{
     const {items}=await request('/api/schedule?month='+month);
     const upcoming=items.filter(item=>item.event_date>=today&&['meeting','rental','custom'].includes(item.category));
     return ['이번 달 남은 일정 '+upcoming.length+'건',upcoming.slice(0,3).map(item=>item.event_date.slice(5).replace('-','/')+' '+item.start_time.slice(0,5)+' · '+item.title)];
    },
    news:async()=>{
     const {items}=await request('/api/admin',token);
     const ongoing=items.filter(item=>item.status==='ongoing');
     return ['진행 중 '+ongoing.length+'건 · 전체 '+items.length+'건',ongoing.slice(0,3).map(item=>item.title)];
    },
    books:async()=>{
     const {items}=await request('/api/books?admin=1',token);
     const published=items.filter(item=>item.published);
     return ['공개 '+published.length+'권 · 전체 '+items.length+'권',published.slice(0,3).map(item=>item.title)];
    },
    visual:async()=>{
     const {slides}=await request('/api/key-visual');
     return ['게시 슬라이드 '+slides.length+'장',slides[0]?.alt?['첫 슬라이드 · '+slides[0].alt]:[]];
    },
    space:async()=>{
     const {images,updated_at}=await request('/api/space-admin',token);
     return ['공개 사진 '+images.length+'장',updated_at?['최근 변경 · '+dateKey(new Date(updated_at))]:[]];
    },
    sms:async()=>{
     const data=await request(smsStatus,token,{action:'status'});
     const active=(data.subscribers||[]).filter(item=>item.status==='active').length;
     return ['수신동의 '+active+'명',['발송 기록 '+(data.campaigns||[]).length+'건',data.configured?'발송 설정 확인됨':'발송 설정 대기']];
    }
   };
   await Promise.all(Object.entries(cards).map(async ([id,read])=>{
    render(id,'불러오는 중…');
    try{
     const result=await read();
     if(run===generation)render(id,...result);
    }catch{
     if(run===generation)render(id,'조회할 수 없습니다.',['잠시 후 새로고침해 주세요.']);
    }
   }));
  }catch(error){
   if(run!==generation)return;
   if(error.status===401||error.status===403){session.clear();show(false);}
   $('message').textContent=error.message;
  }finally{
   if(run===generation)$('reload').disabled=false;
  }
 }

 $('login').addEventListener('submit',async event=>{
  event.preventDefault();
  const form=event.currentTarget;
  const button=form.querySelector('button');
  const fields=new FormData(form);
  button.disabled=true;
  $('message').textContent='';
  try{
   const data=await request('/api/admin',null,{action:'login',email:fields.get('email').trim(),password:fields.get('password')});
   if(!session.save(data.token,data.expires_in,data.refresh_token))throw Error('로그인 정보를 저장하지 못했습니다.');
   enforceAdminExclusion();
   form.reset();
   await load();
  }catch(error){$('message').textContent=error.message;}
  finally{button.disabled=false;}
 });
 $('reload').addEventListener('click',load);
 $('logout').addEventListener('click',()=>{
  generation++;
  session.clear();
  show(false);
  $('message').textContent='로그아웃했습니다.';
 });
 if(session.read())load();
})();
