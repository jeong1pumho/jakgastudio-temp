(()=>{
'use strict';
const $=id=>document.getElementById(id), panel=$('panel'), period=$('period'), session=window.JAKAdminSession;
const num=new Intl.NumberFormat('ko-KR',{maximumFractionDigits:1}), fmt=n=>n==null?'—':num.format(n), pct=(n,d)=>d?fmt(n/d*100)+'%':'—';
const dateKey=(offset=0)=>new Date(Date.now()+(9-24*offset)*3600000).toISOString().slice(0,10), launch='2026-11-26';
const names={'/':'Home','/space':'작가와 공간 소개','/news':'모임·행사','/books':'작가 추천 도서','/calendar':'월간 캘린더','/visit':'방문 안내','/programs':'운영 프로그램','/programs/bookstore':'책방','/programs/book-club':'독서모임','/programs/writing-class':'글쓰기 모임','/programs/space-rental':'공간 대관','/programs/event-planning':'행사 기획'};
const sources={'naver':'네이버(세부 미확인)','naversearch':'네이버 검색','naverplace':'네이버 플레이스','naverblog':'네이버 블로그','daangn':'당근','google':'구글','instagram':'인스타그램','threads':'스레드','kakao':'카카오','직접 방문':'직접·출처 미확인','출처 미확인':'직접·출처 미확인','직접·확인 불가':'직접·출처 미확인'};
const source=x=>sources[String(x||'').toLowerCase()]||x||'직접·출처 미확인';
const colors=['#60816b','#7396ad','#b7a58e','#a48daa','#a6afb8','#d2c2a7','#728b98'];
const thresholds=[0,10,30,60,120,300,600], increments=[0,10,20,30,60,180,300];
const bucket=n=>n===0?'도달':n<60?n+'초 이상':n/60+'분 이상';
const parts=r=>String(r.detail||'').split('|'), count=r=>Number(r.event_count)||0, sum=rs=>rs.reduce((a,r)=>a+count(r),0);
function group(rs,key){const m=new Map;for(const r of rs){const k=key(r);m.set(k,(m.get(k)||0)+count(r))}return [...m].sort((a,b)=>b[1]-a[1]||String(a[0]).localeCompare(String(b[0]),'ko'))}
const tally=rs=>thresholds.map(t=>sum(rs.filter(r=>Number(parts(r)[3])===t)));
const minimum=rs=>tally(rs).reduce((s,n,i)=>s+n*increments[i],0);
const area=r=>{const [,,,c,,,,reg,city]=parts(r);if(!c||['미확인','XX','ZZ'].includes(c))return '미확인';if(c!=='KR')return '해외';if(reg==='49')return '제주';if(/^(11|26|27|28|29|30|31|41|42|43|44|45|46|47|48|50|51|52)$/.test(reg))return '국내 타지역';return /^(?:jeju(?:[- ]si| city)?|cheju(?:[- ]si)?|seogwipo(?:[- ]si)?|제주(?:시)?|서귀포(?:시)?)$/i.test(city||'')?'제주':'미확인'};
const section=p=>p==='/news'||p.startsWith('/news/')?'모임·행사':p==='/books'||p.startsWith('/books/')?'작가 추천 도서':p==='/programs'||p.startsWith('/programs/')?'운영 프로그램':names[p]||p;
function el(tag,cls,txt,parent){const x=document.createElement(tag);if(cls)x.className=cls;if(txt!=null)x.textContent=txt;if(parent)parent.append(x);return x}
function note(p,t){el('p','muted',t,p)}
function table(p,heads,rows){if(!rows.length){note(p,'집계된 데이터가 없습니다.');return}const wrap=el('div','va-tablewrap',null,p),t=el('table','va-table',null,wrap),h=el('thead',null,null,t),tr=el('tr',null,null,h);heads.forEach(v=>el('th',null,v,tr));const body=el('tbody',null,null,t);for(const row of rows){const tr=el('tr',null,null,body);for(const v of row)el('td',null,String(v??'—'),tr)}}
function detail(p,label,build){const d=el('details','va-detail',null,p);el('summary',null,label,d);const body=el('div','va-detail-body',null,d);let built=false;d.addEventListener('toggle',()=>{if(d.open&&!built){built=true;build(body)}});return d}
function card(p,label,sub){const a=el('article','va-card',null,p);el('h3',null,label,a);if(sub)note(a,sub);return a}
function toggle(d){d.open=!d.open;if(d.open)d.scrollIntoView({block:'nearest',behavior:'smooth'})}
function bars(p,rows,den,opts={}){if(!rows.length){note(p,'집계된 데이터가 없습니다.');return}const max=Math.max(1,...rows.map(r=>r[1]));rows.forEach(([label,n],i)=>{const b=el(opts.click?'button':'div','va-bar-row',null,p);if(opts.click){b.type='button';b.onclick=()=>opts.click(label);b.setAttribute('aria-label',label+' '+fmt(n)+' '+(opts.unit||'건')+' 상세 보기')};const top=el('div','va-bar-top',null,b);el('span',null,label,top);el('strong',null,fmt(n)+(opts.unit||'건')+(den?' · '+pct(n,den):''),top);const track=el('div','va-track',null,b),fill=el('div','va-fill',null,track);fill.style.width=(n/max*100)+'%';fill.style.background=opts.color||colors[i%colors.length];b.title=label+' '+fmt(n)+(opts.unit||'건')+(den?' ('+pct(n,den)+')':'')})}
function heading(p,n,title,desc){const h=el('div','va-step',null,p);el('span','va-eyebrow',n,h);el('h2',null,title,h);note(h,desc)}
function kpi(p,label,value,sub,build){const b=el('article','va-kpi',null,p),btn=el('button','va-kpi-button',null,b);btn.type='button';el('span',null,label,btn);el('strong',null,value,btn);el('small',null,sub||'',btn);const d=detail(b,'상세 보기',build);btn.onclick=()=>toggle(d)}
function range(){const today=dateKey(),dom=Number(today.slice(-2)),week=(new Date(today+'T00:00:00Z').getUTCDay()+6)%7;switch(period.value){case 'all':return {all:true};case 'custom':return {from:$('va-from').value,to:$('va-to').value};case 'today':return {from:today,to:today};case 'yesterday':return {from:dateKey(1),to:dateKey(1)};case 'week':return {from:dateKey(week),to:today};case 'month':return {from:dateKey(dom-1),to:today};case 'previousMonth':{const to=dateKey(dom);return {from:to.slice(0,8)+'01',to}}default:return {from:dateKey(Number(period.value)-1),to:today}}}
let generation=0,data=null,selectedSource='',trafficFilter='normal';
const strategy=window.JAKVisitStrategy;
const title=p=>data?.titles?.[p]||names[p]||p;
const trafficLabels={normal:'일반 방문',bot:'봇 표방',suspected_bot:'자동화·이상 트래픽'};
function trafficAttribution(row){
 if(row.detection_reason==='reviewed_anomaly'){
  if(row.case_code==='2026-12-10-US-1500-1700')return ['Meta 봇 추정','미국 Meta 데이터센터 소재 도시와 집중 접속 패턴 일치. IP 소유 기업 및 User-Agent 미검증.'];
  return ['출처 미확인 이상 트래픽','검토된 이상 유입. 사업자 식별 근거 없음.'];
 }
 if(row.traffic_type==='bot'){
  const names=['Google','Naver','Microsoft','Meta','OpenAI','Anthropic'];
  return [names.includes(row.bot_provider)?row.bot_provider+' 봇 표방':'기타 봇 표방','User-Agent에 봇 명칭 표방. 공식 사업자 여부 미검증.'];
 }
 if(row.traffic_type==='suspected_bot'&&row.detection_reason==='automation_ua')return ['자동화 도구 추정 (출처 미확인)','User-Agent에 자동화 도구 신호가 있으나 개별 도구명·사업자는 저장하지 않음.'];
 return ['출처 미확인 이상 트래픽','접속 주체를 판별할 근거 부족.'];
}
function attributionTotals(rows){
 const groups=new Map();
 for(const r of rows){
  if(!['bot','suspected_bot'].includes(r.traffic_type))continue;
  const [label,reason]=trafficAttribution(r),key=JSON.stringify([r.traffic_type,label,reason]);
  const a=groups.get(key)||{type:r.traffic_type,label,reason,visits:0,views:0,clicks:0,transitions:0};
  const n=Number(r.event_count);
  if(r.kind==='page_view'){a.views+=n;if(String(r.detail).split('|')[5]==='start')a.visits+=n;}
  if(r.kind==='click')a.clicks+=n;
  if(r.kind==='transition')a.transitions+=n;
  groups.set(key,a);
 }
 return [...groups.values()].sort((a,b)=>b.visits-a.visits||b.views-a.views||b.clicks-a.clicks||a.label.localeCompare(b.label));
}
function renderAttribution(parent,rows){
 const box=card(parent,'접속 출처별 집계','표방 및 추정 출처 · 공식 사업자 확인과 구분');
 const totals=attributionTotals(rows);
 if(!totals.length){note(box,'선택한 방문 유형에 집계된 접속이 없습니다.');return;}
 table(box,['접속 출처','방문 시작','페이지 조회','클릭','탐색·시간 이벤트','판별 근거'],totals.map(x=>[x.label,fmt(x.visits)+'건',fmt(x.views)+'회',fmt(x.clicks)+'회',fmt(x.transitions)+'건',x.reason]));
 note(box,'방문·조회·클릭·탐색 이벤트는 서로 다른 집계 단위입니다. 탐색·시간 이벤트 수는 체류시간이 아닙니다. 사업자 추정은 확인된 사례에만 적용합니다.');
}
function render(){panel.replaceChildren();if(!data)return;
 const r=data.range||range(),raw=data.counts||[],allScoped=data.scopedCounts,classified=r.all?allScoped:allScoped.filter(x=>x.day>=r.from&&x.day<=r.to),rows=trafficFilter==='all'?raw:classified.filter(x=>x.traffic_type===trafficFilter),min=r.from||raw.reduce((a,b)=>a<b.day?a:b.day,dateKey()),max=r.to||dateKey();
 const reviewed=classified.filter(x=>x.detection_reason==='reviewed_anomaly');
 if(trafficFilter==='normal'&&allScoped.some(x=>x.detection_reason==='reviewed_anomaly'))note(panel,'일부 과거 집계는 방문 시작·페이지 조회와 후속 탐색·체류·클릭 기록을 연결할 수 없어 후속 지표 및 비교에 측정 범위 차이가 있을 수 있습니다.');
 if(trafficFilter==='bot')note(panel,'User-Agent에 봇 이름을 표방한 접속입니다. 실제 공식 사업자 여부는 검증되지 않았습니다.');
 if(trafficFilter==='suspected_bot')note(panel,'자동화 신호 또는 검토된 이상 유입을 표시합니다. 별도 탐지 경고 자체는 개별 방문의 확정 판정이 아닙니다.');
 const views=rows.filter(r=>r.kind==='page_view'),measured=views.filter(r=>['start','continue'].includes(parts(r)[5])),visits=measured.filter(r=>parts(r)[5]==='start'),routes=rows.filter(r=>r.kind==='transition'&&parts(r)[0]==='route'),arrivals=routes.filter(r=>parts(r)[3]==='0'),clicks=rows.filter(r=>r.kind==='click'),n=sum(visits),v=sum(views),mv=sum(measured),at=tally(routes),seconds=minimum(routes),covered=at[0],legacy=v-mv,hasVisits=max>=launch,hasTime=covered>0;
 const metricTime=(den)=>hasTime&&den?fmt(seconds/den)+'초':'—',displayDuration=s=>s>=60?fmt(s/60)+'분':fmt(s)+'초';
 note(panel,min+' ~ '+max+' · 한국 시간 · 운영 환경별 자체 집계');if(legacy)note(panel,'방문 시작 측정 이전 조회 '+fmt(legacy)+'회는 방문당 지표에서 제외합니다.');if(covered!==mv)note(panel,'시간 측정 진입 '+fmt(covered)+'회 / 방문 측정 대상 조회 '+fmt(mv)+'회. 수집 누락·기간 경계로 차이가 날 수 있습니다.');
 const kp=el('div','va-kpis',null,panel);kpi(kp,'총 방문',hasVisits?fmt(n)+'건':'—','방문 시작 기준',p=>table(p,['일자','방문'],group(visits,x=>x.day).sort((a,b)=>b[0].localeCompare(a[0])).map(([d,c])=>[d,fmt(c)])));kpi(kp,'페이지 조회',fmt(v)+'회','선택 기간 전체',p=>table(p,['페이지','조회'],group(views,x=>x.path).map(([path,c])=>[title(path),fmt(c)])));kpi(kp,'방문당 페이지 조회',n?new Intl.NumberFormat('ko-KR',{maximumFractionDigits:2,minimumFractionDigits:2}).format(mv/n)+'회':'—','방문 측정 대상 조회 기준',p=>note(p,'측정 대상 조회 '+fmt(mv)+'회 ÷ 방문 시작 '+fmt(n)+'건. 방문자가 아닌 집계 건수입니다.'));kpi(kp,'방문당 확인 체류시간',metricTime(n),'최소 확인값',p=>note(p,'최소 확인 시간 '+displayDuration(seconds)+' ÷ 방문 시작 '+fmt(n)+'건. 실제 시간은 더 길 수 있으며 기간 경계에서 방문과 조회의 모집단이 다를 수 있습니다.'));
 if(['bot','suspected_bot','all'].includes(trafficFilter))renderAttribution(panel,trafficFilter==='all'?classified:rows);
 if(['normal','all'].includes(trafficFilter))strategy.render({parent:panel,allRows:trafficFilter==='all'?(data.allRows||rows):allScoped.filter(x=>x.traffic_type==='normal'),range:r,today:data.today||dateKey(),helpers:{el,note,table,detail,card,parts,group,sum,tally,minimum,source,area,section,title}});
 const daily=card(panel,'일별 방문 추이','막대를 선택하면 해당 날짜의 상세 정보를 확인할 수 있습니다.');const vm=new Map(group(visits,x=>x.day)),pm=new Map(group(views,x=>x.day)),days=[];for(let t=Date.parse(min+'T00:00:00Z'),end=Date.parse(max+'T00:00:00Z');t<=end&&days.length<50000;t+=86400000)days.push(new Date(t).toISOString().slice(0,10));const chart=el('div','va-daily',null,daily),maxDay=Math.max(1,...vm.values());const ddetail=detail(daily,'일별 상세 데이터',p=>table(p,['날짜','방문','조회'],days.slice().reverse().map(d=>[d,d<launch?'—':fmt(vm.get(d)||0),fmt(pm.get(d)||0)])));const selected=el('p','muted',null,daily);for(const d of days){const val=vm.get(d)||0,b=el('button','va-day',null,chart);b.type='button';b.title=d+' · 방문 '+(d<launch?'미측정':fmt(val))+' · 조회 '+fmt(pm.get(d)||0);b.setAttribute('aria-label',b.title);const col=el('span','va-day-col',null,b),f=el('span','va-day-fill',null,col);f.style.height=(val/maxDay*100)+'%';el('span','va-day-label',d.slice(5),b);b.onclick=()=>{selected.textContent=b.title;ddetail.open=true}};
 heading(panel,'STEP 01 · ACQUISITION','유입 분석','어디에서, 어느 지역에서, 어떤 페이지로 들어왔는가?');const agrid=el('div','va-grid3',null,panel);const bySource=group(visits,x=>source(parts(x)[0])),byEntry=group(visits,x=>x.path);const ac=card(agrid,'유입 채널','방문 시작 기준');const cd=detail(ac,'채널별 첫 페이지 · 홍보 캠페인',p=>{table(p,['채널','최초 페이지','방문'],group(visits,x=>JSON.stringify([source(parts(x)[0]),x.path])).map(([key,c])=>{const [s,path]=JSON.parse(key);return [s,title(path),fmt(c)]}));table(p,['캠페인','방문'],group(visits.filter(x=>parts(x)[2]),x=>source(parts(x)[0])+' · '+parts(x)[2]).map(([k,c])=>[k,fmt(c)]))});bars(ac,bySource,n,{click:()=>toggle(cd)});ac.append(cd);note(ac,'앱이 출처를 전달하지 않으면 직접·출처 미확인에 포함됩니다. 기존 네이버 및 세부 출처가 불명확한 네이버 유입은 네이버(세부 미확인)으로 유지합니다. 네이버 플레이스·블로그 및 당근은 전용 UTM 링크를 권장합니다.');
 const loc=visits.filter(x=>parts(x)[6]==='geo1'),ln=sum(loc),byArea=group(loc,area),geo=card(agrid,'지역별 유입','지역 수집 대상 '+fmt(ln)+'건 / 수집 전 '+fmt(n-ln)+'건');const gd=detail(geo,'도시 · 지역별 채널 · 최초 페이지',p=>{table(p,['지역','국가','도시','방문'],group(loc,x=>JSON.stringify([area(x),parts(x)[3],parts(x)[8]||'도시 미확인'])).map(([k,c])=>[...JSON.parse(k),fmt(c)]));table(p,['지역','채널','첫 페이지','방문'],group(loc,x=>JSON.stringify([area(x),source(parts(x)[0]),x.path])).map(([k,c])=>{const [a,s,path]=JSON.parse(k);return [a,s,title(path),fmt(c)]}));table(p,['지역','모임·행사 진입','방문'],group(loc.filter(x=>section(x.path)==='모임·행사'),x=>JSON.stringify([area(x),x.path])).map(([k,c])=>{const [a,path]=JSON.parse(k);return [a,title(path),fmt(c)]}))});if(ln){let offset=0;const segments=byArea.map(([a,c],i)=>{const start=offset;offset+=c/ln*100;return `${colors[i%colors.length]} ${start}% ${offset}%`});const donut=el('button','va-donut',null,geo);donut.type='button';donut.style.background='conic-gradient('+segments.join(',')+')';donut.setAttribute('aria-label','지역 상세');el('span',null,fmt(ln)+'건',donut);donut.onclick=()=>toggle(gd)}bars(geo,byArea,ln,{click:()=>toggle(gd)});geo.append(gd);note(geo,'접속 IP 기반 추정 지역 · 거주지와 다를 수 있음');
 const ent=card(agrid,'최초 유입 페이지','방문 시작 기준'),ed=detail(ent,'전체 최초 유입 페이지',p=>table(p,['페이지','방문','비중'],byEntry.map(([path,c])=>[title(path),fmt(c),pct(c,n)])));bars(ent,byEntry.slice(0,7).map(([path,c])=>[title(path),c]),n,{click:()=>toggle(ed)});ent.append(ed);
 heading(panel,'STEP 02 · EXPLORATION','탐색 분석','어떤 페이지로 이동하고, 어떤 콘텐츠에 관심을 보였는가?');const journey=card(panel,'유입 채널별 방문 경로','채널과 최초 페이지를 선택하면 기록된 다음 페이지를 확인할 수 있습니다.');const channelSelect=el('select','va-select',null,journey);channelSelect.setAttribute('aria-label','유입 채널');const allSources=[...new Set([...bySource.map(x=>x[0]),...arrivals.map(x=>source(parts(x)[1]))])];for(const s of allSources){const o=el('option',null,s,channelSelect);o.value=s}if(allSources.includes(selectedSource))channelSelect.value=selectedSource;const journeyBody=el('div',null,null,journey);function drawJourney(){journeyBody.replaceChildren();selectedSource=channelSelect.value;const s=selectedSource,sv=visits.filter(x=>source(parts(x)[0])===s),sr=arrivals.filter(x=>source(parts(x)[1])===s),entries=group(sv,x=>x.path);el('div','va-source',s?s+' · '+fmt(sum(sv))+'건':'유입 데이터 없음',journeyBody);const arrow=()=>el('div','va-arrow','↓',journeyBody);arrow();const fs=el('div','va-flow',null,journeyBody),next=el('div','va-next',null,journeyBody);function drawNext(path){next.replaceChildren();el('h4',null,title(path)+' → 다음 페이지',next);const nr=sr.filter(x=>{const trail=parts(x)[2];return trail&&trail.split(',').length===1&&trail.split('~')[0]===path});const ng=group(nr,x=>x.path);bars(next,ng.map(([p,c])=>[title(p),c]),0);note(next,'기록된 두 번째 페이지 도달 건수 · 이탈률 또는 개인별 전환율 아님');for(const b of fs.children)b.setAttribute('aria-pressed',String(b.dataset.path===path))}for(const [path,c] of entries){const b=el('button','va-flow-node',null,fs);b.type='button';b.dataset.path=path;el('span',null,title(path),b);el('strong',null,fmt(c)+'건',b);b.onclick=()=>drawNext(path)}if(entries.length)drawNext(entries[0][0]);else note(next,'최초 유입 기록 없음');detail(journeyBody,'선택 채널의 전체 이동 경로',p=>table(p,['관측 이동 경로','도달'],group(sr,x=>JSON.stringify([parts(x)[2],x.path])).map(([k,c])=>{const [trail,path]=JSON.parse(k);return [[s,...(trail?trail.split(',').map(v=>title(v.split('~')[0])):[]),title(path)].join(' → '),fmt(c)]})));}channelSelect.onchange=drawJourney;drawJourney();
 const exp=el('div','va-grid2',null,panel),content=card(exp,'콘텐츠 관심도','전체 페이지 조회 기준');const contentGroups=group(views,x=>section(x.path));function contentRows(items){const by=group(items,x=>x.path);return by.map(([path,c])=>{const pr=routes.filter(x=>x.path===path),a=tally(pr)[0];return [title(path),fmt(sum(visits.filter(x=>x.path===path))),fmt(c),a?fmt(minimum(pr)/a)+'초':'—',fmt(a)]})}const detailByGroup=new Map;for(const [g,c] of contentGroups){detailByGroup.set(g,detail(content,g+' · '+fmt(c)+'회',p=>table(p,['페이지','최초 유입','조회','평균 확인 시간','시간 측정 진입'],contentRows(views.filter(x=>section(x.path)===g)))))}bars(content,contentGroups,v,{unit:'회',click:g=>toggle(detailByGroup.get(g))});for(const d of detailByGroup.values())content.append(d);note(content,'페이지별 시간은 측정된 진입 건수를 분모로 한 최소 확인 평균입니다.');
 const time=card(exp,'체류시간 분석','화면이 실제 표시된 시간 · 최소 확인값');const timeK=el('div','va-time-kpis',null,time);for(const [label,val] of [['전체 확인 시간',hasTime?displayDuration(seconds):'—'],['방문당 평균',metricTime(n)],['페이지당 평균',metricTime(covered)]]){const k=el('div','va-small-kpi',null,timeK);el('span',null,label,k);el('strong',null,val,k)}const td=detail(time,'페이지별 체류시간 상세',p=>table(p,['페이지',...thresholds.map(bucket),'최소 평균'],group(routes,x=>x.path).map(([path])=>{const a=routes.filter(x=>x.path===path),t=tally(a);return [title(path),...t.map(fmt),t[0]?fmt(minimum(a)/t[0])+'초':'—']})));bars(time,thresholds.slice(1).map((t,i)=>[bucket(t),at[i+1]]),covered,{unit:'회',color:colors[0],click:()=>toggle(td)});time.append(td);note(time,'시간별 수치는 누적 도달 횟수입니다. 비중 분모는 시간 측정 진입 '+fmt(covered)+'회. 10초 미만은 확인 시간 0초로 계산하며 10분 이후는 추가 측정하지 않습니다.');
 heading(panel,'STEP 03 · ACTION','행동 분석','방문과 참여에 필요한 정보를 확인하거나 실제 측정 가능한 행동을 했는가?');const act=el('div','va-kpis',null,panel);for(const [label,path] of [['방문 안내 조회','/visit'],['월간 캘린더 조회','/calendar']]){const vv=views.filter(x=>x.path===path);kpi(act,label,fmt(sum(vv))+'회','전체 조회의 '+pct(sum(vv),v),p=>table(p,['날짜','조회'],group(vv,x=>x.day).map(([k,c])=>[k,fmt(c)])))}const action=x=>parts(x)[0];const contact=new Set(['전화 클릭','길찾기 클릭','이메일 클릭','문자 클릭']),subscribe=new Set(['문자 신청 열기','문자 신청 완료']);for(const [label,filter,sub] of [['전화·길찾기·연락',contact,'실제 클릭 집계'],['문자 알림 신청',subscribe,'실제 신청 이벤트 집계']]){const cs=clicks.filter(x=>filter.has(action(x)));kpi(act,label,fmt(sum(cs))+'건',sub,p=>{table(p,['행동','페이지','클릭'],group(cs,x=>JSON.stringify([action(x),x.path])).map(([k,c])=>{const [a,path]=JSON.parse(k);return [a,title(path),fmt(c)]}));table(p,['유입 채널','행동','클릭'],group(cs,x=>JSON.stringify([source(parts(x)[1]),action(x)])).map(([k,c])=>[...JSON.parse(k),fmt(c)]))})}note(panel,'예약·모임 신청 및 오프라인 방문 완료는 현재 미측정입니다. 문자 알림 신청은 모임 신청과 구분합니다.');detail(panel,'전체 클릭 · 페이지 사이 이동 · 접속 기기 상세',p=>{table(p,['페이지','클릭 행동','건수'],group(clicks,x=>JSON.stringify([x.path,action(x)])).map(([k,c])=>{const [path,a]=JSON.parse(k);return [title(path),a.replace(/^(메뉴|링크) (\/.*)$/,(_,a,b)=>a+' '+title(b)),fmt(c)]}));table(p,['이동 전','이동 후','건수'],group(rows.filter(x=>x.kind==='transition'&&parts(x)[0]!=='route'),x=>JSON.stringify([x.path,x.detail])).map(([k,c])=>[...JSON.parse(k).map(title),fmt(c)]));table(p,['접속 기기','조회'],group(views.filter(x=>parts(x).length>=5),x=>parts(x)[4]).map(([k,c])=>[k,fmt(c)]));table(p,['접속 국가','조회'],group(views.filter(x=>parts(x).length>=5),x=>parts(x)[3]).map(([k,c])=>[k,fmt(c)]))});
 if(['suspected_bot','all'].includes(trafficFilter))renderTrafficAnomalies(panel,raw,reviewed);
 if(['bot','suspected_bot','all'].includes(trafficFilter)){
  const botRows=classified.filter(x=>x.kind==='page_view'&&parts(x)[5]==='start'&&['bot','suspected_bot'].includes(x.traffic_type)&&(trafficFilter==='all'||x.traffic_type===trafficFilter));
  const botCard=card(panel,'방문 유형 상세','서버 UA 기반 추정 및 검토된 이상 유입 · 선택 범위 기준');
  table(botCard,['유형','표방·추정 출처','최초 유입 페이지','방문'],group(botRows,x=>JSON.stringify([trafficLabels[x.traffic_type],trafficAttribution(x)[0],x.path])).map(([key,n])=>{const [kind,provider,path]=JSON.parse(key);return [kind,provider,title(path),fmt(n)];}));
  note(botCard,'자체 수집 API에 도달한 방문만 집계됩니다. JavaScript를 실행하지 않는 크롤러는 미측정될 수 있습니다.');
  if(trafficFilter!=='bot'&&reviewed.length){const review=card(panel,'검토된 이상 유입','방문 시작·페이지 조회에 한해 분리 · 후속 이벤트는 소급 차감하지 않음');table(review,['사례','추정 출처','판별 근거','분리 방문'],group(reviewed,x=>JSON.stringify([x.case_code,trafficAttribution(x)[0],x.reason+' '+trafficAttribution(x)[1]])).map(([key,n])=>[...JSON.parse(key),fmt(n)+'건']));}
 }
}
function findTrafficAnomalies(rows){
 const hours=new Map();
 for(const row of rows){
  if(row.kind!=='page_view')continue;
  const [channel,hour,,country,device,visit]=String(row.detail||'').split('|');
  const n=Number(row.event_count);
  if(visit!=='start'||!Number.isSafeInteger(n)||n<=0||!/^\d{4}-\d{2}-\d{2}$/.test(row.day)||!/^([01]\d|2[0-3])$/.test(hour))continue;
  const key=row.day+' '+hour;
  if(!hours.has(key))hours.set(key,{total:0,countries:new Map()});
  const h=hours.get(key);h.total+=n;
  if(!/^[A-Z]{2}$/.test(country)||['XX','ZZ'].includes(country))continue;
  if(!h.countries.has(country))h.countries.set(country,{n:0,pc:0,direct:0,paths:new Map()});
  const c=h.countries.get(country);c.n+=n;
  if(device==='PC')c.pc+=n;
  if(['직접·확인 불가','직접 방문','출처 미확인'].includes(channel))c.direct+=n;
  c.paths.set(row.path,(c.paths.get(row.path)||0)+n);
 }
 const result=[];
 for(const [key,h] of hours)for(const [country,c] of h.countries){
  if(c.n<20||c.n/h.total<0.8||c.pc/c.n<0.9||c.direct/c.n<0.9)continue;
  const top=[...c.paths.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,3);
  result.push({day:key.slice(0,10),hour:key.slice(11),country,n:c.n,total:h.total,pc:c.pc,direct:c.direct,top});
 }
 return result.sort((a,b)=>b.day.localeCompare(a.day)||b.hour.localeCompare(a.hour)||b.n-a.n);
}

function renderTrafficAnomalies(parent,rows,reviewed=[]){
 heading(parent,'STEP 04 · TRAFFIC QUALITY','이상 트래픽 분석','자동화 의심 패턴을 확인합니다. 개별 방문 유형의 판정이나 접속 차단은 아닙니다.');
 const box=card(parent,'시간대별 집중 유입','선택 기간 · 한국시간 · 방문 시작 기준');
 const findings=findTrafficAnomalies(rows);
 note(box,'감지 기준: 같은 시간대 한 국가 20건 이상·전체의 80% 이상, 해당 국가 방문의 PC·출처 미확인 비율 각각 90% 이상. 국적만으로 판단하지 않습니다.');
 if(!findings.length){note(box,'선택 기간에 위 기준을 충족하는 집중 유입이 관측되지 않았습니다. 봇이 없다는 뜻은 아닙니다.');return;}
 const n=findings.reduce((a,r)=>a+r.n,0);
 el('h3',null,'이상 패턴 '+fmt(findings.length)+'개 시간대 · 관련 방문 '+fmt(n)+'건',box);
 table(box,['날짜·시간','국가 코드','관련 방문','검토된 추정 출처','시간대 비중','PC 비중','출처 미확인','주요 최초 페이지'],findings.map(r=>{
  const matches=reviewed.filter(x=>x.kind==='page_view'&&x.day===r.day&&parts(x)[1]===r.hour&&parts(x)[3]===r.country&&parts(x)[5]==='start');
  const sources=group(matches,x=>trafficAttribution(x)[0]);const covered=sum(matches);
  const labels=sources.map(([label,n])=>label+' '+fmt(n)+'건');
  if(covered<r.n)labels.push('출처 미확인 '+fmt(r.n-covered)+'건');
  return [r.day+' '+r.hour+'시',r.country,fmt(r.n)+'건',labels.join(' / '),pct(r.n,r.total),pct(r.pc,r.n),pct(r.direct,r.n),r.top.map(([p,c])=>title(p)+' '+fmt(c)+'건').join(' / ')];
 }));
 note(box,'위 방문 건수는 이상 패턴에 포함된 집계이며 봇 확정 건수나 고유 방문자 수가 아닙니다. 기존 방문·탐색·행동 통계는 변경하지 않았습니다.');
}

async function load(){const run=++generation,r=range();if(!r.all&&(!r.from||!r.to||r.from>r.to||r.to>dateKey())){$('status').textContent='조회 기간을 올바르게 선택하세요.';data=null;panel.replaceChildren();return}$('status').textContent='조회 중…';$('reload').disabled=true;try{const today=dateKey(),compare=r.all?null:strategy.windowFor(r.from,r.to,today),token=await session.token(),params=new URLSearchParams(r.all?{range:'all'}:{from:compare?.matched?.priorFrom||r.from,to:r.to}),resp=await fetch('/api/visit-analytics?'+params,{headers:{Authorization:'Bearer '+token},cache:'no-store'}),x=await resp.json().catch(()=>({}));if(!resp.ok)throw Object.assign(Error(x.error||'조회 오류'),{status:resp.status});if(run!==generation)return;if(!Array.isArray(x.counts)||!Array.isArray(x.scopedCounts))throw Error('방문 통계 응답 오류');const allRows=x.counts;data={...x,range:r,today,allRows,counts:r.all?allRows:allRows.filter(row=>row.day>=r.from&&row.day<=r.to)};$('reports').hidden=false;$('signin').hidden=true;$('logout').hidden=false;$('reload').hidden=false;render();$('status').textContent='조회 완료'}catch(e){if(run!==generation)return;data=null;panel.replaceChildren();if([401,403].includes(e.status)){$('reports').hidden=true;$('signin').hidden=false}else{$('reports').hidden=false;$('reload').hidden=false}$('status').textContent=e.message||'조회 실패'}finally{if(run===generation)$('reload').disabled=false}}
$('va-traffic-type').value=trafficFilter;$('va-traffic-type').onchange=()=>{trafficFilter=$('va-traffic-type').value;selectedSource='';render();};
period.onchange=()=>{$('va-custom').hidden=period.value!=='custom';if(period.value!=='custom')load();else{++generation;$('reload').disabled=false;$('status').textContent='기간을 선택한 뒤 조회하세요. 기존 결과는 이전 조회 기간입니다.'}};$('va-apply').onclick=load;$('reload').onclick=load;$('logout').onclick=()=>{++generation;session.clear();location.reload()};$('va-from').max=$('va-to').max=dateKey();$('va-from').value=dateKey(6);$('va-to').value=dateKey();if(session.read())load();else $('signin').hidden=false;
})();
