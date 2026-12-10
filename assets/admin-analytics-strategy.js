(()=>{
'use strict';
const DAY=86400000,LAUNCH='2026-11-26',GEO_LAUNCH='2026-12-02';
const shift=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const days=(a,b)=>Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/DAY)+1;
const within=(rows,from,to)=>rows.filter(r=>r.day>=from&&r.day<=to);
const maxDate=(a,b)=>a>b?a:b,minDate=(a,b)=>a<b?a:b;
const number=n=>Number.isFinite(n)?new Intl.NumberFormat('ko-KR',{maximumFractionDigits:1}).format(n):'—';
const ratio=(n,d)=>d>0?n/d:null;
const pc=r=>r==null?'—':number(100*r)+'%';
const signed=(n,suffix='')=>(n>0?'+':'')+number(n)+suffix;
const delta=(n,p,unit='건')=>n==null||p==null?'비교 불가':signed(n-p,unit)+(p>0?' ('+signed((n-p)/p*100,'%')+')':n===0?' (변화 없음)':' (이전 0 · 증가율 미산출)');
const pp=(n,p)=>n==null||p==null?'비교 불가':signed((n-p)*100,'%p');
const between=(n,p,unit)=>n==null||p==null?'비교 불가':signed(n-p,unit);
const classify=p=>p==='/'||p==='/space'?'브랜드 소개':p==='/news'||p.startsWith('/news/')||p==='/books'||p.startsWith('/books/')||p==='/programs'||p.startsWith('/programs/')?'콘텐츠':'기타';
function windowFor(from,to,today){if(!from||!to)return null;const length=days(from,to);if(!Number.isFinite(length)||length<1)return null;const priorFrom=shift(from,-length),priorTo=shift(from,-1);const a=maxDate(from,shift(LAUNCH,length)),b=minDate(to,shift(today,-1));return {priorFrom,priorTo,length,matched:a<=b?{from:a,to:b,priorFrom:shift(a,-length),priorTo:shift(b,-length)}:null};}
function render({parent,allRows,range,today,helpers}){
 const {el,note,table,detail,card,parts,group,sum,tally,minimum,source,area,section,title}=helpers;
 const summary=card(parent,'전략적 방문 분석','자동 분석 · 선택 기간의 관측 데이터 기반 · AI API 미사용');summary.classList.add('va-strategy');
 const dates=range.all?null:windowFor(range.from,range.to,today);
 const currentRows=range.all?allRows:within(allRows,range.from,range.to);
 const m=dates?.matched||null;
 function stats(rows){
  const views=rows.filter(r=>r.kind==='page_view'),measured=views.filter(r=>['start','continue'].includes(parts(r)[5])),visits=measured.filter(r=>parts(r)[5]==='start'),routes=rows.filter(r=>r.kind==='transition'&&parts(r)[0]==='route'),arrivals=routes.filter(r=>parts(r)[3]==='0'),clicks=rows.filter(r=>r.kind==='click'),loc=visits.filter(r=>parts(r)[6]==='geo1'),n=sum(visits),v=sum(views),mv=sum(measured),locn=sum(loc),jeju=sum(loc.filter(r=>area(r)==='제주')),at=tally(routes),sec=minimum(routes),second=arrivals.filter(r=>parts(r)[2]&&parts(r)[2].split(',').length===1),action=r=>parts(r)[0];
  const counts=group(visits,r=>source(parts(r)[0])),entry=group(visits,r=>r.path),content=views.filter(r=>classify(r.path)==='콘텐츠'),contentGroups=group(content,r=>section(r.path)),pageContent=group(content,r=>r.path),contacts=sum(clicks.filter(r=>['전화 클릭','길찾기 클릭','문자 클릭','이메일 클릭'].includes(action(r)))),opened=sum(clicks.filter(r=>action(r)==='문자 신청 열기')),completed=sum(clicks.filter(r=>action(r)==='문자 신청 완료')),visitView=sum(views.filter(r=>r.path==='/visit')),calendar=sum(views.filter(r=>r.path==='/calendar'));
  const pathTime=pageContent.map(([path,count])=>{const rs=routes.filter(r=>r.path===path),t=tally(rs);return {path,count,observed:t[0],avg:ratio(minimum(rs),t[0])}}).filter(r=>r.observed>=3).sort((a,b)=>b.avg-a.avg||b.observed-a.observed||a.path.localeCompare(b.path));
  const edges=group(second,r=>JSON.stringify([source(parts(r)[1]),parts(r)[2].split('~')[0],r.path]));
  const entryNext=entry.map(([path,starts])=>({path,starts,next:sum(second.filter(r=>parts(r)[2].split('~')[0]===path))}));
  return {n,v,mv,locn,jeju,at,sec,counts,entry,contentGroups,pageContent,pathTime,edges,entryNext,contacts,opened,completed,visitView,calendar,second:sum(second),brand:sum(visits.filter(r=>classify(r.path)==='브랜드 소개')),contentEntry:sum(visits.filter(r=>classify(r.path)==='콘텐츠')),depth:ratio(mv,n),dwell:at[0]>0?ratio(sec,n):null,pageDwell:ratio(sec,at[0]),long:ratio(at[2],at[0]),local:ratio(jeju,locn),unknown:counts.find(([k])=>k==='직접·출처 미확인')?.[1]||0};
 }
 const c=stats(currentRows),a=m?stats(within(allRows,m.from,m.to)):null,b=m?stats(within(allRows,m.priorFrom,m.priorTo)):null;
 const startMeasured=range.all||range.to>=LAUNCH,small=c.n<20;
 const labels=el('div','va-strategy-meta',null,summary);
 if(!dates)note(labels,range.trafficFiltered?'방문 유형 필터가 적용되어 이전 기간 비교를 생략합니다. 선택 기간의 현재 집계만 해석합니다.':'전체 기간은 직전 동일 기간 비교 대상이 없습니다. 현재 집계만 해석합니다.');
 else {note(labels,'선택 기간 '+range.from+' ~ '+range.to+' · 직전 동일 '+dates.length+'일 '+dates.priorFrom+' ~ '+dates.priorTo);if(m){note(labels,'실제 비교: '+m.from+' ~ '+m.to+' ↔ '+m.priorFrom+' ~ '+m.priorTo+' ('+days(m.from,m.to)+'일씩)'+(m.from!==range.from||m.to!==range.to?' · 수집 시작 전 또는 오늘 미완료 날짜 제외':''));}else note(labels,'비교 불가: 양쪽에 대응하는 완료된 방문 측정 날짜가 없습니다.');}
 if(!range.all&&range.to===today)note(labels,'오늘은 현재 시점까지의 부분 집계입니다. 완료된 날짜만 비교합니다.');
 const diagnosis=el('div','va-strategy-diagnosis',null,summary);el('h4',null,'종합 진단',diagnosis);
 const lead=c.counts[0],top=c.contentGroups[0];
 let diag=!startMeasured?'방문 시작 측정 이전 기간입니다. 페이지 조회 기록만 해석할 수 있습니다.':!c.n?'선택 기간에 방문 시작이 기록되지 않았습니다. 유입 성과나 이탈을 판단할 수 없습니다.':`방문 ${number(c.n)}건 중 ${lead[0]} ${number(lead[1])}건(${pc(ratio(lead[1],c.n))})이 가장 많습니다. ${top?top[0]+' '+number(top[1])+'회가 주요 콘텐츠 조회입니다. ':''}방문 안내 ${number(c.visitView)}회, 월간 캘린더 ${number(c.calendar)}회가 기록됐습니다. 실제 방문·모임 참여 전환은 확인할 수 없습니다.`;
 if(a&&b)diag+=' 완료된 비교 기간의 방문은 '+number(b.n)+'건 → '+number(a.n)+'건('+delta(a.n,b.n)+')입니다.';
 el('p',null,diag,diagnosis);if(small||a&&b&&(a.n<20||b.n<20))note(diagnosis,'방문 표본 20건 미만인 기간이 있어 증감과 순위는 참고용입니다. 20건은 내부 해석 기준이며 통계적 유의성을 뜻하지 않습니다.');
 const highlights=el('div','va-grid2 va-strategy-highlights',null,summary),positive=el('section','va-strategy-item',null,highlights),risk=el('section','va-strategy-item',null,highlights);
 el('h4',null,'확인된 성과',positive);el('h4',null,'개선·점검 사항',risk);
 const plus=[],minus=[];
 if(c.n&&lead)plus.push('최다 유입: '+lead[0]+' '+number(lead[1])+'건('+pc(ratio(lead[1],c.n))+')');
 if(top)plus.push('주요 콘텐츠: '+top[0]+' '+number(top[1])+'회 조회');
 if(c.contacts||c.completed)plus.push('연락 클릭 '+number(c.contacts)+'건 · 문자 신청 완료 '+number(c.completed)+'건 관측');
 if(a&&b&&a.n>b.n)plus.push('비교 기간 방문 '+delta(a.n,b.n)+' (완료된 날짜 기준)');
 if(!plus.length)plus.push('성과를 판단할 수 있는 관측 데이터가 부족합니다.');
 if(c.n&&ratio(c.unknown,c.n)>=.25)minus.push('직접·출처 미확인 '+pc(ratio(c.unknown,c.n))+' · 채널 성과 구분 필요');
 if(c.locn<10)minus.push('지역 수집 '+number(c.locn)+'건 · 제주 비중 판단 표본 부족');else if(c.local<.3)minus.push('지역 수집 대상 중 제주 '+pc(c.local)+' · 지역 유입 점검');
 if(c.v&&(c.visitView+c.calendar)/c.v<.1)minus.push('방문 안내·캘린더 조회 '+number(c.visitView+c.calendar)+'회 · 연결 동선 점검');
 if(a&&b&&a.n<b.n)minus.push('비교 기간 방문 '+delta(a.n,b.n)+' (완료된 날짜 기준)');
 if(!minus.length)minus.push('현재 규칙으로 뚜렷한 이상 신호 없음. 실제 신청과 오프라인 방문은 미측정입니다.');
 for(const [host,lines] of [[positive,plus],[risk,minus]]){const list=el('ul',null,null,host);for(const line of lines.slice(0,3))el('li',null,line,list);}
 const more=el('details','va-detail va-strategy-more',null,summary);el('summary',null,'세부 전략 분석 · 8개 항목',more);
 const grid=el('div','va-grid2 va-strategy-grid',null,more);
 function item(label,body,extra){const x=el('section','va-strategy-item',null,grid);el('h4',null,label,x);el('p',null,body,x);if(extra)note(x,extra);return x}
 item('01. 방문 추세',startMeasured?`방문 ${number(c.n)}건 · 전체 조회 ${number(c.v)}회 · 방문당 ${c.depth==null?'—':number(c.depth)+'회'}`:`조회 ${number(c.v)}회 · 방문 시작 미측정`,a&&b?'완료된 비교 기간: 방문 '+delta(a.n,b.n)+' / 페이지 조회 '+delta(a.v,b.v,'회'):'직전 기간 증감은 비교 가능한 날짜가 있을 때 표시합니다.');
 function movement(x,y){const p=new Map(y),q=new Map(x);return [...new Set([...p.keys(),...q.keys()])].map(k=>[k,q.get(k)||0,p.get(k)||0,(q.get(k)||0)-(p.get(k)||0)]).sort((l,r)=>r[3]-l[3]||r[1]-l[1]||l[0].localeCompare(r[0],'ko'))}
 const channelComparable=a&&b&&m.priorFrom>='2026-12-09';
 const channelChanges=channelComparable?movement(a.counts,b.counts):null,up=channelChanges?.find(x=>x[3]>0),down=channelChanges?.slice().reverse().find(x=>x[3]<0);
 const channelItem=item('02. 유입 채널',lead?`${lead[0]} ${number(lead[1])}건(${pc(ratio(lead[1],c.n))}) · 직접·출처 미확인 ${number(c.unknown)}건(${pc(ratio(c.unknown,c.n))})`:'측정된 유입 채널 없음',channelChanges?(up?'최대 증가 '+up[0]+' '+signed(up[3],'건'):'증가 채널 없음')+' · '+(down?'최대 감소 '+down[0]+' '+signed(down[3],'건'):'감소 채널 없음'):(a&&b&&!channelComparable?'채널 분류 개편 전·후 또는 전환일이 포함되어 채널별 증감 비교 보류. ':'증감 비교 불가 · ')+'출처 미확인은 실제 직접 방문과 구분할 수 없습니다.');
 if(channelChanges)detail(channelItem,'채널별 비교',p=>table(p,['채널','이전 방문','현재 방문','증감'],channelChanges.map(([k,n,o])=>[k,number(o),number(n),delta(n,o)])));
 let ga=null,gb=null,gm=null;if(m){const gf=maxDate(m.from,shift(GEO_LAUNCH,dates.length));if(gf<=m.to){gm={from:gf,to:m.to,priorFrom:shift(gf,-dates.length),priorTo:m.priorTo};ga=stats(within(allRows,gm.from,gm.to));gb=stats(within(allRows,gm.priorFrom,gm.priorTo));}}
 const geoComparable=ga&&gb&&ga.locn>0&&gb.locn>0&&ga.locn===ga.n&&gb.locn===gb.n;
 item('03. 지역 분석',c.locn?`제주 ${number(c.jeju)}건 / 지역 수집 대상 ${number(c.locn)}건(${pc(c.local)}) · 전체 방문 중 지역 수집 ${pc(ratio(c.locn,c.n))}`:'지역 수집 기록 없음',geoComparable?'지역 비교 '+gm.from+'~'+gm.to+' ↔ '+gm.priorFrom+'~'+gm.priorTo+': 제주 비중 '+pc(gb.local)+' → '+pc(ga.local)+' ('+pp(ga.local,gb.local)+')'+(ga.locn<20||gb.locn<20?' · 표본 부족':''):'지역 수집 시작일 또는 수집 범위 차이로 비중 변화 비교 보류. 접속 지역은 거주지와 다를 수 있습니다.');
 item('04. 최초 유입',c.n?`홈·공간 소개 ${number(c.brand)}건(${pc(ratio(c.brand,c.n))}) · 콘텐츠 ${number(c.contentEntry)}건(${pc(ratio(c.contentEntry,c.n))}) · 기타 ${number(c.n-c.brand-c.contentEntry)}건`:'최초 유입 기록 없음',a&&b?'콘텐츠 진입 비중 '+pc(ratio(b.contentEntry,b.n))+' → '+pc(ratio(a.contentEntry,a.n))+' · '+pp(ratio(a.contentEntry,a.n),ratio(b.contentEntry,b.n)):'최초 페이지 분류이며 검색어 또는 방문 의도를 뜻하지 않습니다.');
 const edge=c.edges[0],weak=c.entryNext.filter(x=>x.starts>=5&&x.next===0).sort((l,r)=>r.starts-l.starts)[0];
 const edgeText=edge?(()=>{const [s,p,q]=JSON.parse(edge[0]);return s+' → '+title(p)+' → '+title(q)+' '+number(edge[1])+'건';})():'두 번째 페이지 경로 기록 없음';
 const journey=item('05. 방문 경로',`두 번째 페이지 도달 ${number(c.second)}건 · 최다 관측 경로: ${edgeText}`,weak?`${title(weak.path)} 최초 유입 ${number(weak.starts)}건에 대해 두 번째 페이지 도달 기록이 없습니다. 실제 이탈률로 해석하지 마세요.`:'경로는 누적 발생 건수입니다. 개인별 이탈률·전환율은 계산하지 않습니다.');
 detail(journey,'주요 이동 경로 및 최초 페이지',p=>{table(p,['채널','첫 페이지','다음 페이지','도달'],c.edges.map(([k,n])=>{const [s,f,t]=JSON.parse(k);return [s,title(f),title(t),number(n)]}));table(p,['최초 페이지','유입','두 번째 도달'],c.entryNext.map(x=>[title(x.path),number(x.starts),number(x.next)]))});
 const best=c.pageContent[0],long=c.pathTime[0],contentChange=a&&b?movement(a.pageContent,b.pageContent):null,contentUp=contentChange?.find(x=>x[3]>0),contentDown=contentChange?.slice().reverse().find(x=>x[3]<0);
 const ci=item('06. 콘텐츠 관심도',best?`조회 최다: ${title(best[0])} ${number(best[1])}회. ${long?'평균 확인 시간 최다(진입 3회 이상): '+title(long.path)+' '+number(long.avg)+'초(진입 '+number(long.observed)+'회).':'체류 비교에 충분한 페이지별 진입 기록 없음.'}`:'콘텐츠 조회 기록 없음',contentChange?`${contentUp?'조회 최대 증가 '+title(contentUp[0])+' '+signed(contentUp[3],'회'):'조회 증가 콘텐츠 없음'} · ${contentDown?'최대 감소 '+title(contentDown[0])+' '+signed(contentDown[3],'회'):'조회 감소 콘텐츠 없음'}`:'조회 증가 기여는 인과관계가 아닌 관측된 조회수 변화입니다.');
 if(contentChange)detail(ci,'콘텐츠별 조회 증감',p=>table(p,['콘텐츠','이전 조회','현재 조회','증감'],contentChange.map(([k,n,o])=>[title(k),number(o),number(n),delta(n,o,'회')])));
 item('07. 체류시간',c.at[0]?`방문당 최소 확인 ${c.dwell==null?'—':number(c.dwell)+'초'} · 페이지당 ${number(c.pageDwell)}초 · 30초 이상 ${pc(c.long)}(진입 ${number(c.at[0])}회 기준)`:'시간 측정 진입 기록 없음',a&&b?'완료된 비교 기간: 방문당 최소 시간 '+between(a.dwell,b.dwell,'초')+' · 30초 이상 비중 '+pp(a.long,b.long):'누적 시간 기준의 증분 합계이며 정확한 세션 길이가 아닙니다.');
 const action=item('08. 행동 분석',`방문 안내 ${number(c.visitView)}회 · 월간 캘린더 ${number(c.calendar)}회 · 연락 관련 클릭 ${number(c.contacts)}건 · 문자 알림 신청 완료 이벤트 ${number(c.completed)}건`,a&&b?'완료된 비교 기간: 안내 '+delta(a.visitView,b.visitView,'회')+' / 캘린더 '+delta(a.calendar,b.calendar,'회')+' / 연락 '+delta(a.contacts,b.contacts,'건'):'예약·모임 신청과 실제 방문은 미측정이며 문자 알림 신청과 별개입니다.');
 detail(action,'행동 집계 기준',p=>{table(p,['행동','선택 기간'],[['방문 안내 조회',number(c.visitView)+'회'],['월간 캘린더 조회',number(c.calendar)+'회'],['연락 클릭',number(c.contacts)+'건'],['문자 신청 열기',number(c.opened)+'건'],['문자 신청 완료',number(c.completed)+'건'],['실제 모임 신청·방문','미측정']]);note(p,'동일 방문자의 반복 클릭을 포함할 수 있으며 실제 신청자 수나 전환율이 아닙니다.')});
 if(a&&b){const metrics=[['방문 시작',a.n,b.n,delta(a.n,b.n)],['전체 조회',a.v,b.v,delta(a.v,b.v,'회')],['방문당 조회',a.depth,b.depth,between(a.depth,b.depth,'회')],['방문당 최소 확인 시간',a.dwell,b.dwell,between(a.dwell,b.dwell,'초')],['30초 이상 도달 비중',pc(a.long),pc(b.long),pp(a.long,b.long)],['방문 안내 조회',a.visitView,b.visitView,delta(a.visitView,b.visitView,'회')],['캘린더 조회',a.calendar,b.calendar,delta(a.calendar,b.calendar,'회')],['연락 클릭',a.contacts,b.contacts,delta(a.contacts,b.contacts)],['문자 신청 완료 이벤트',a.completed,b.completed,delta(a.completed,b.completed)]];detail(summary,'직전 기간 비교표 · 수치 근거',p=>table(p,['지표','이전','현재','증감'],metrics.map(([k,n,o,d])=>[k,typeof o==='string'?o:number(o),typeof n==='string'?n:number(n),d])));}
 const tasks=[];function task(score,label,reason){tasks.push({score,label,reason})}
 if(!startMeasured||small)task(110,'분석 표본 확보',`현재 방문 ${number(c.n)}건. 완료된 7~30일 단위로 데이터를 모은 뒤 추세를 재판단하세요.`);
 if(c.n&&ratio(c.unknown,c.n)>=.25)task(96,'홍보 채널 추적 개선',`직접·출처 미확인 ${pc(ratio(c.unknown,c.n))}. 지원하는 UTM 값으로 인스타그램·스레드 등 홍보 링크를 구분하고 실제 유입을 확인하세요.`);
 if(c.locn<10||c.n&&c.locn/c.n<.5)task(80,'제주 유입 측정 보강',`지역 수집 ${number(c.locn)}건. 제주 지역 홍보를 실행하고 동일 기간의 접속 지역 집계와 함께 판단하세요.`);
 else if(c.local!=null&&c.local<.3)task(90,'제주 지역 유입 강화',`지역 수집 대상 중 제주 ${pc(c.local)}. 이호테우·제주 독서모임 등의 지역 검색 콘텐츠와 지역 홍보를 점검하세요.`);
 if(c.v&&(c.visitView+c.calendar)/c.v<.1)task(94,'콘텐츠에서 방문 정보로 연결',`방문 안내·캘린더 조회 합계 ${number(c.visitView+c.calendar)}회(전체 조회 대비 ${pc((c.visitView+c.calendar)/c.v)}). 콘텐츠 상세에 일정·방문 안내 링크를 점검하세요. 이는 전환율이 아닙니다.`);
 if(c.at[0]>=10&&c.long!=null&&c.long<.25)task(84,'콘텐츠 첫 화면과 안내 문구 점검',`30초 이상 도달 ${pc(c.long)}. 페이지 첫 화면의 모임 핵심 정보와 다음 행동을 더 쉽게 찾도록 점검하세요.`);
 if(best)task(72,'관심 콘텐츠 활용',`${title(best[0])} ${number(best[1])}회 조회. 해당 소재의 다음 홍보에서 링크별 유입과 행동을 비교하세요.`);
 if(lead&&lead[1]/c.n>.5)task(76,'핵심 유입 채널 유지·다변화',`${lead[0]} 비중 ${pc(lead[1]/c.n)}. 기존 핵심 채널을 유지하되 다른 채널도 추적 가능한 링크로 시험하세요.`);
 task(69,'실제 참여 성과 연결','예약·모임 신청 및 오프라인 방문을 별도로 기록해 온라인 관심과 실제 성과를 구분하세요.');
 task(50,'정기 비교 기준 유지','동일 기간·완료된 날짜 기준으로 유입과 행동 지표를 점검하세요.');
 task(40,'수집 환경 점검','관리자 방문 제외와 외부 유입 식별 설정을 확인하고 미측정 항목은 0건으로 단정하지 마세요.');
 const priorities=el('div','va-strategy-priorities',null,summary);el('h4',null,'전략적 실행 우선순위',priorities);const ol=el('ol',null,null,priorities);for(const t of tasks.sort((a,b)=>b.score-a.score).slice(0,3)){const li=el('li',null,null,ol);el('strong',null,t.label,li);el('p',null,t.reason,li)}
 note(summary,'해석 기준: 집계 단위와 측정 범위를 구분합니다. 표본 20건, 출처 미확인 25%, 제주 비중 30%, 방문 정보 조회 10% 등은 내부 점검을 위한 임시 규칙이며 업계 평균이나 성과 판정 기준이 아닙니다.');
}
window.JAKVisitStrategy={windowFor,render};
})();
