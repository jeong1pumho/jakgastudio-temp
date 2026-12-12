(function participantUI(){
 'use strict';
 const $=id=>document.getElementById(id),app=$('participant-app'),dialog=$('participant-dialog'),form=$('participant-form'),session=window.JAKAdminSession;
 const state={news:[],events:[],persons:[],registrations:[],templates:[],history:[],tab:'events',eventId:null,personId:null,selected:new Set(),filters:{month:'',type:'',status:'',q:''},personSearch:'',regSearch:'',regStatus:'',modal:null,busy:false};
 const types={reading:'독서',writing:'글쓰기',exhibition:'전시',themed:'주제모임',special:'특별행사',other:'기타'};
 const operators={studio:'자체 운영',rental:'외부 주최·대관',other:'기타'};
 const eventStatus={open:'모집 중',closed:'모집 마감',ended:'종료',cancelled:'취소'};
 const application={applied:'신청',confirmed:'확정',cancelled:'취소'};
 const attendance={unknown:'미확인',attended:'참석',absent:'불참'};
 const methods={'':'미확인',transfer:'계좌이체',card:'카드',cash:'현금',other:'기타'};
 const discovery={unknown:'미확인',daangn:'당근',instagram:'인스타그램',threads:'스레드',naver:'네이버',google:'구글',website:'홈페이지',kakao:'카카오',referral:'지인 소개',walkin:'현장 방문',other:'기타'};
 const appMethods={own:'자체 채널',naver:'네이버',daangn:'당근'};
 const appMethodLabel=v=>v==='other'?'기타 (기존)':appMethods[v]||'미확인';
 const smsStatus={preparing:'처리 중·확인 필요',simulated:'모의 발송 완료',accepted:'솔라피 접수',failed:'실패',unknown:'결과 확인 필요'};
 const targets={selected:'선택한 참가자',confirmed:'참가 확정자',unpaid:'확정자 중 미결제·부분결제',all:'취소 제외 전체',cancelled:'취소자 (취소·환불 안내용)'};
 const standardTemplateIds=['6b651340-0fd0-4a86-96be-bc66963a0001','6b651340-0fd0-4a86-96be-bc66963a0002','6b651340-0fd0-4a86-96be-bc66963a0003'];
 const orderedTemplates=rows=>[...rows].sort((a,b)=>{const rank=t=>{const i=standardTemplateIds.indexOf(t.id);return i<0?standardTemplateIds.length:i};return rank(a)-rank(b)});
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const money=n=>Number(n||0).toLocaleString('ko-KR')+'원', today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const findEvent=id=>state.events.find(e=>e.id===id),findPerson=id=>state.persons.find(p=>p.id===id),findReg=id=>state.registrations.find(r=>r.id===id),current=()=>findEvent(state.eventId);
 const rowsFor=id=>state.registrations.filter(r=>r.event_id===id), personRows=id=>state.registrations.filter(r=>r.person_id===id);
 const isCancelled=r=>findEvent(r.event_id)?.status==='cancelled';
 const outstanding=r=>Math.max(0,Number(r.refund_target||0)-Number(r.refund_krw||0));
 const age=r=>Math.max(0,Math.floor((Date.parse(today())-Date.parse(r.refund_since||today()))/86400000));
 const sourceKey=e=>e.news_id?'linked':e.original_deleted_at?'deleted':e.source==='linked'?'detached':'manual';
 const sources={linked:'게시물 연결',deleted:'원본 삭제',detached:'연결 해제',manual:'직접 등록'};
 const linkLabel=e=>sources[sourceKey(e)];
 const initialQuery=new URLSearchParams(location.search);
 state.refundNews=initialQuery.get('news')||'';
 if(initialQuery.has('refunds'))state.tab='refunds';
 else if(initialQuery.get('event'))state.eventId=initialQuery.get('event');
 function refundPanel(){
  const rows=state.registrations.filter(r=>outstanding(r)&&(!state.refundNews||findEvent(r.event_id)?.news_id===state.refundNews)).sort((a,b)=>age(b)-age(a));
  const total=rows.reduce((s,r)=>s+outstanding(r),0);
  const body=rows.map(r=>{
   const e=findEvent(r.event_id),d=age(r);
   return '<tr><td>'+btn('open-event',e.title,e.id)+'<small>'+esc(eventStatus[e.status])+' · '+esc(linkLabel(e))+'</small></td>'+
    cell(findPerson(r.person_id)?.name||'—')+cell(money(r.received_krw))+cell(money(r.refund_target))+cell(money(r.refund_krw))+
    '<td><strong>'+money(outstanding(r))+'</strong></td><td><span class="refund-flag '+(d<3?'soon':'')+'">'+(d>=7?'장기 미환불':d>=3?'환불 필요':'환불 예정')+' · '+(d?d+'일':'오늘')+'</span><small>'+esc(r.refund_since)+'</small></td><td>'+btn('edit-reg','환불 기록',r.id,'primary')+'</td></tr>';
  }).join('');
  return '<section class="panel"><div class="section-head"><h2>미환불 '+rows.length+'건 · '+money(total)+'</h2>'+(state.refundNews?btn('refunds','전체 내역 보기'):'')+'</div><p class="muted">환불 대상 확정일부터 오래된 순입니다. 실제 송금 후 누적 환불액을 기록하세요. 자동 송금이나 문자 발송은 없습니다.</p>'+
   (rows.length?table(['행사','참가자','수납액','환불 예정액','환불액','미환불액','경과일','관리'],body):'<p class="refund-note">남은 환불 내역이 없습니다.</p>')+'</section>';
 }
 function refundFields(r,e){
  const history=(state.refundHistory||[]).filter(h=>h.registration_id===r.id);
  const changes=history.map(h=>{
    const v=h.after_values,b=h.before_values;
    return '<div>'+esc(new Date(h.changed_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}))+' · 예정 '+money(b?.[1])+' → '+money(v[1])+' · 환불 '+money(b?.[2])+' → '+money(v[2])+' '+esc(v[3]||'')+' '+esc(v[4]||'')+'</div>';
  }).join('');
  return '<section class="refund-note"><strong>환불 관리</strong><p>'+(e.status==='cancelled'?'주최 측 취소로 수납액 전액이 환불 대상입니다.':'환불할 총액을 입력하세요. 대상이 아니면 0원으로 유지합니다.')+' 실제 송금은 직접 처리하세요.</p><div class="form-grid">'+
    input('refund_target','환불 예정액 (총액)',r.refund_target??0,'number','min="0" max="10000000" required '+(e.status==='cancelled'?'readonly':''))+
    input('refund_done','환불 완료일 (완료 시 오늘 자동 입력)',r.refund_done||'','date','max="'+today()+'"')+'</div>'+
    '<p id="refundBalance" aria-live="polite"></p>'+textarea('refund_note','환불 메모',r.refund_note||'','maxlength="1000"')+
    (history.length?'<details><summary>환불 변경 이력 '+history.length+'건</summary><div class="refund-history">'+changes+'</div></details>':'')+'</section>';
 }
 function updateRefundBalance(e){
  const f=form.elements,received=Number(f.received_krw.value),paid=Number(f.refund_krw.value);
  if(e.status==='cancelled')f.refund_target.value=received;
  const target=Number(f.refund_target.value);
  $('refundBalance').textContent=paid>received||target>received?'수납액을 초과할 수 없습니다.':'미환불액 '+money(Math.max(0,target-paid))+(paid>target?' · 예정액도 실제 환불액으로 맞춰집니다.':'');
 }
 const net=r=>Number(r.received_krw)-Number(r.refund_krw), due=r=>isCancelled(r)||r.application_status==='cancelled'?0:Math.max(0,Number(r.fee_krw)-Number(r.received_krw));
 const paidLabel=r=>outstanding(r)?'미환불 '+money(outstanding(r)):r.fee_krw===0?'해당 없음':r.refund_krw>0&&net(r)===0?'환불 완료':r.refund_krw>0?'부분 환불':net(r)>=r.fee_krw?'완료':net(r)>0?'부분결제':'미결제';
 const eventLabel=e=>e?e.title+' · '+e.event_date:'삭제된 행사';
 const dates=e=>e.event_date+(e.end_date&&e.end_date!==e.event_date?' ~ '+e.end_date:'');
 const times=e=>[e.start_time?.slice(0,5),e.end_time?.slice(0,5)].filter(Boolean).join('~');
 const options=(obj,val)=>Object.entries(obj).map(([k,v])=>`<option value="${esc(k)}"${String(val??'')===k?' selected':''}>${esc(v)}</option>`).join('');
 const btn=(a,t,id='',cl='')=>`<button type="button" class="btn ${cl}" data-act="${esc(a)}"${id?` data-id="${esc(id)}"`:''}>${esc(t)}</button>`;
 const input=(name,label,val='',type='text',extra='')=>`<label>${esc(label)}<input name="${name}" type="${type}" value="${esc(val)}" ${extra}></label>`;
 const select=(name,label,obj,val='',extra='')=>`<label>${esc(label)}<select name="${name}" ${extra}>${options(obj,val)}</select></label>`;
 const textarea=(name,label,val='',extra='')=>`<label>${esc(label)}<textarea name="${name}" rows="3" ${extra}>${esc(val)}</textarea></label>`;
 const table=(heads,body)=>`<div class="table-wrap"><table><thead><tr>${heads.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${body||`<tr><td colspan="${heads.length}" class="empty">등록된 정보가 없습니다.</td></tr>`}</tbody></table></div>`;
 const cell=(x)=>`<td>${esc(x)}</td>`;
 const kpis=items=>`<div class="kpis">${items.map(([k,v])=>`<div><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join('')}</div>`;
 const normalizePhone=v=>String(v??'').trim().replace(/[\s().-]/g,'');
 function status(s,kind=''){const el=$('participant-status');el.textContent=s;el.className=kind?'notice '+kind:'notice';el.hidden=!s;}
 function modalError(s){const el=$('participant-modal-error');el.textContent=s;el.hidden=!s;}
 function setBusy(on){state.busy=on;for(const x of document.querySelectorAll('#participant-form button,#participant-app button')){if(on){if(!x.disabled){x.disabled=true;x.dataset.pending='1';}}else if(x.dataset.pending==='1'){x.disabled=false;delete x.dataset.pending;}}}
 async function api(op,fields={}){
  const headers={Authorization:'Bearer '+await session.token()};
  if(op)headers['Content-Type']='application/json';
  const res=await fetch('/api/admin?action=participants',{method:op?'POST':'GET',headers,body:op?JSON.stringify({op,...fields}):undefined,cache:'no-store'});
  const data=await res.json().catch(()=>({}));
  if(!res.ok)throw Object.assign(Error(data.error||'관리자 요청 실패'),{status:res.status});
  return data;
 }
 function showLogin(){session.clear();state.news=[];state.events=[];state.persons=[];state.registrations=[];state.templates=[];state.history=[];state.refundHistory=[];state.selected.clear();state.eventId=null;state.personId=null;app.innerHTML='';app.hidden=true;$('participant-login').hidden=false;$('participant-logout').hidden=true;if(dialog.open)dialog.close();state.modal=null;}
 async function load(){const data=await api();Object.assign(state,data);if(state.eventId&&!current())state.eventId=null;if(state.personId&&!findPerson(state.personId))state.personId=null;state.selected=new Set([...state.selected].filter(id=>findReg(id)?.event_id===state.eventId));$('participant-login').hidden=true;$('participant-logout').hidden=false;app.hidden=false;render();}
 function handleError(e){if(e.status===401||e.status===403&&/관리자 권한/.test(e.message)){showLogin();status('다시 로그인해 주세요.','error');}else if(dialog.open)modalError(e.message||'요청을 처리하지 못했습니다.');else status(e.message||'요청을 처리하지 못했습니다.','error');}
 async function run(fn){if(state.busy)return;setBusy(true);try{await fn();}catch(e){handleError(e);}finally{setBusy(false);}}
 function openModal(title,content,onSubmit,submit='저장'){
  if(dialog.open)dialog.close();state.modal={onSubmit};$('participant-modal-title').textContent=title;$('participant-modal-content').innerHTML=content;$('participant-modal-save').textContent=submit;$('participant-modal-save').hidden=!onSubmit;modalError('');dialog.showModal();
 }
 function closeModal(){if(dialog.open)dialog.close();state.modal=null;}
 function values(){return Object.fromEntries(new FormData(form).entries());}
 async function save(op,fields,after){await api(op,fields);closeModal();if(after)after();await load();status('저장했습니다.','success');}
 function render(){
  const header=`<div class="page-head"><div><h1>참가자 관리</h1><p>행사별 신청 · 결제 · 출석 · 안내 문자 관리</p></div>${btn('reload','새로고침')}</div><div class="tabs"><button class="tab ${state.tab==='events'?'active':''}" data-act="events" type="button">행사별 관리</button><button class="tab ${state.tab==='people'?'active':''}" data-act="people" type="button">전체 참가자</button><button class="tab ${state.tab==='refunds'?'active':''}" data-act="refunds" type="button">미환불 관리 ${state.registrations.filter(outstanding).length?'('+state.registrations.filter(outstanding).length+')':''}</button></div>`;
  if(state.tab==='refunds'){app.innerHTML=header+refundPanel();return;}
  app.innerHTML=header+(state.tab==='events'?(current()?renderEvent(current()):renderEvents()):(state.personId&&findPerson(state.personId)?renderPerson(findPerson(state.personId)):renderPeople()));
 }
 function renderEvents(){
  const f=state.filters,month=today().slice(0,7),monthly=state.events.filter(e=>e.status!=='cancelled'&&e.event_date.slice(0,7)===month),ids=new Set(monthly.map(e=>e.id)),regs=state.registrations.filter(r=>ids.has(r.event_id));
  const es=state.events.filter(e=>(!f.source||sourceKey(e)===f.source)&&(!f.month||e.event_date.startsWith(f.month))&&(!f.type||e.event_type===f.type)&&(!f.status||e.status===f.status)&&(!f.q||e.title.toLowerCase().includes(f.q.toLowerCase()))).sort((a,b)=>{
   const aFuture=a.event_date>=today()&&a.status!=='cancelled'&&a.status!=='ended',bFuture=b.event_date>=today()&&b.status!=='cancelled'&&b.status!=='ended';if(aFuture!==bFuture)return aFuture?-1:1;return aFuture?a.event_date.localeCompare(b.event_date):b.event_date.localeCompare(a.event_date);
  });
  const body=es.map(e=>{const rr=rowsFor(e.id),confirmed=rr.filter(r=>r.application_status==='confirmed').length;return `<tr><td><button class="text-link" data-act="open-event" data-id="${e.id}">${esc(e.title)}</button><small>${esc(dates(e))} ${esc(times(e))} · ${linkLabel(e)}</small></td>${cell(types[e.event_type])}${cell(e.fee_krw?money(e.fee_krw):'무료')}${cell(confirmed+'/'+(e.capacity??'제한 없음'))}${cell(rr.filter(r=>!isCancelled(r)&&r.attendance_status==='attended').length+'명')}${cell(money(rr.reduce((s,r)=>s+net(r),0)))}<td>${esc(eventStatus[e.status])}${rr.some(outstanding)?'<small class="refund-flag">미환불 '+money(rr.reduce((s,r)=>s+outstanding(r),0))+'</small>':''}</td><td>${btn('edit-event','수정',e.id)}</td></tr>`;}).join('');
  return kpis([['이번 달 행사',monthly.length+'건'],['이번 달 신청',regs.length+'건'],['이번 달 실제 참석',regs.filter(r=>r.attendance_status==='attended').length+'명·회'],['이번 달 행사 순수납액',money(regs.reduce((s,r)=>s+net(r),0))]])+`<section class="panel"><div class="section-head"><h2>행사 목록</h2>${btn('new-event','+ 행사 추가','','primary')}</div><form id="event-filters" class="filters">${input('month','행사 월',f.month,'month')}${select('type','행사 유형',{'':'전체',...types},f.type)}${select('status','행사 상태',{'':'전체',...eventStatus},f.status)}${select('source','게시물 연결',{'':'전체',...sources},f.source)}${input('q','행사명 검색',f.q,'search')}<button class="btn" type="submit">검색</button>${btn('clear-events','초기화')}</form><p class="muted">총 ${es.length}개 행사 · 예정 행사 가까운 날짜순, 종료 행사 최근 날짜순</p>${table(['행사명 / 일정','유형','참가비','확정 / 정원','실제 참석','순수납액','상태','관리'],body)}</section>`;
 }
 function renderEvent(e){
  const rr=rowsFor(e.id),confirmed=rr.filter(r=>r.application_status==='confirmed'),paid=confirmed.filter(r=>!isCancelled(r)&&r.fee_krw>0&&net(r)>=r.fee_krw),cancelled=rr.filter(r=>r.application_status==='cancelled').length;
  const q=state.regSearch.toLowerCase(),pn=normalizePhone(q),filtered=rr.filter(r=>{const p=findPerson(r.person_id);return (!state.regStatus||r.application_status===state.regStatus)&&(!q||p?.name.toLowerCase().includes(q)||pn&&p?.phone?.includes(pn));}).sort((a,b)=>a.applied_date.localeCompare(b.applied_date)||a.created_at.localeCompare(b.created_at));
  const feeColumns=e.fee_krw>0||rr.some(r=>r.fee_krw>0||r.received_krw>0);
  const body=filtered.map(r=>{const p=findPerson(r.person_id)||{}, checked=state.selected.has(r.id)?' checked':'';
   return `<tr><td><input aria-label="${esc(p.name)} 선택" type="checkbox" data-check="${r.id}"${checked}></td><td><button class="text-link" data-act="open-person" data-id="${esc(p.id)}">${esc(p.name)}</button><small>${esc(p.phone||'연락처 없음')}</small></td>${cell(r.applied_date)}<td><select aria-label="신청 상태" data-reg-status="${r.id}">${options(application,r.application_status)}</select></td>${feeColumns?`<td>${esc(paidLabel(r))}<small>${money(net(r))} / ${money(r.fee_krw)}</small></td>`:''}<td><select aria-label="참가 상태" data-attendance="${r.id}" ${isCancelled(r)||r.application_status!=='confirmed'?'disabled':''}>${options(attendance,r.attendance_status)}</select></td>${cell(discovery[r.discovery])}<td class="note">${esc(r.note||'—')}</td><td><div class="actions">${btn('edit-reg','수정',r.id)}${btn('sms-one','문자',r.id)}${outstanding(r)?'':btn('delete-reg','삭제',r.id,'danger')}</div></td></tr>`;
  }).join('');
  const full=confirmed.length>=Number(e.capacity||Infinity),width=e.capacity?Math.min(100,confirmed.length/e.capacity*100):0;
  return `<section class="panel">${btn('back-events','← 행사 목록')}${e.original_deleted_at?'<p class="refund-note">원본 게시물이 삭제되었습니다. 참가자 및 결제 기록은 보존됩니다. 행사 수정에서 게시물을 다시 연결할 수 있습니다.</p>':''}${e.status==='cancelled'?'<p class="refund-note">주최 측 취소 · 수납액 전액 환불 대상입니다. 미환불 '+money(rr.reduce((s,r)=>s+outstanding(r),0))+' · 참석 및 미수금 집계 제외</p>':''}<div class="section-head"><div><h2>${esc(e.title)}</h2><p class="muted">${esc(dates(e))} ${esc(times(e))} · ${esc(types[e.event_type])} · ${e.fee_krw?money(e.fee_krw):'무료'} · ${esc(eventStatus[e.status])}</p></div><div class="actions">${btn('edit-event','행사 수정',e.id)}${!rr.length&&!state.history.some(h=>h.event_id===e.id)?btn('delete-event','행사 삭제',e.id,'danger'):''}</div></div><div class="progress"><strong>참가 확정 ${confirmed.length} / ${e.capacity??'제한 없음'}명</strong>${e.capacity?`<div class="track"><i style="width:${width}%"></i></div><span>${full?'정원 충족'+(confirmed.length>e.capacity?' (초과)':''):'잔여 '+(e.capacity-confirmed.length)+'명'}</span>`:''}<span>신청 ${rr.filter(r=>r.application_status==='applied').length}명 · 취소 ${cancelled}명</span></div>${kpis([['참가 확정',confirmed.length+'명'],['실제 참석',rr.filter(r=>!isCancelled(r)&&r.attendance_status==='attended').length+'명'],...(feeColumns?[['결제 완료 (확정자)',paid.length+'명'],['순수납액',money(rr.reduce((s,r)=>s+net(r),0))],['확정자 미수금',money(confirmed.reduce((s,r)=>s+due(r),0))]]:[])])}${e.note?`<p class="muted">행사 비고: ${esc(e.note)}</p>`:''}</section><section class="panel"><div class="section-head"><h2>참가자 리스트</h2><div class="actions">${btn('new-reg','+ 참가자 추가','','primary')}${btn('import','엑셀 등록')}${btn('export','엑셀 저장')}${btn('sms','문자 발송','','primary')}</div></div><form class="filters" id="reg-filters">${input('q','이름·연락처 검색',state.regSearch,'search')}${select('status','신청 상태',{'':'전체',...application},state.regStatus)}<button class="btn">검색</button></form><div class="actions bulk">${btn('select-visible','표시된 명단 전체 선택')}${btn('clear-selected','선택 해제')}<span id="participant-selected-count">${state.selected.size}명 선택</span>${e.status==='cancelled'?'':btn('bulk-confirmed','선택 확정')}${e.status==='cancelled'?'':btn('bulk-attended','선택 참석')}${e.status==='cancelled'?'':btn('bulk-absent','선택 불참')}${feeColumns&&e.status!=='cancelled'?btn('bulk-paid','선택 결제완료'):''}</div>${table(['선택','참가자 / 연락처','신청일','신청',...(feeColumns?['결제']:[]),'참가','인지 경로','비고','관리'],body)}<p class="muted">동일 연락처는 가족·동반 참가자일 수 있습니다. 문자 발송 시 동일 번호에 한 번만 발송합니다. 참가비와 수납액은 개별 기록 기준입니다.</p></section><section class="panel"><div class="section-head"><h2>문자 발송 이력</h2>${btn('templates','문자 템플릿 관리')}</div>${historyTable(state.history.filter(h=>h.event_id===e.id))}</section>`;
 }
 function historyTable(items){
  const body=items.map(h=>`<tr>${cell(new Date(h.created_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}))}${cell(targets[h.target]||(h.target==='waiting'?'대기자 (기존)':h.target==='paid'?'확정자 중 결제 완료 (기존)':h.target))}${cell((h.recipients||[]).length+'개 번호')}${cell(h.mode==='simulation'?'모의':'실제')}${cell(smsStatus[h.status]||h.status)}<td>${btn('history-detail','내용 보기',h.id)}</td></tr>`).join('');
  return table(['발송 일시','대상','번호 수','구분','결과','관리'],body);
 }
 function renderPeople(){
  const q=state.personSearch.toLowerCase(),pn=normalizePhone(q),persons=state.persons.filter(p=>!q||p.name.toLowerCase().includes(q)||pn&&p.phone?.includes(pn)).sort((a,b)=>a.name.localeCompare(b.name,'ko'));
  const body=persons.map(p=>{const rr=personRows(p.id),att=rr.filter(r=>!isCancelled(r)&&r.attendance_status==='attended').map(r=>findEvent(r.event_id)?.event_date).filter(Boolean).sort();return `<tr><td><button class="text-link" data-act="open-person" data-id="${p.id}">${esc(p.name)}</button><small>${esc(p.phone||'연락처 없음')}</small></td>${cell(rr.length+'건')}${cell(att.length+'회')}${cell(att.at(-1)||'—')}${cell(money(rr.reduce((s,r)=>s+net(r),0)))}<td>${btn('edit-person','연락처 수정',p.id)}</td></tr>`;}).join('');
  return `<section class="panel"><div class="section-head"><h2>전체 참가자</h2><span>${persons.length}명</span></div><form class="filters" id="person-filters">${input('q','이름·연락처 검색',state.personSearch,'search')}<button class="btn">검색</button></form>${table(['참가자 / 연락처','신청 기록','누적 참석','최근 참가','순수납액','관리'],body)}<p class="muted">누적 참석은 실제 참석으로 표시한 행사 수입니다. 연락처가 없는 동명이인은 별도 인물로 관리합니다.</p></section>`;
 }
 function renderPerson(p){
  const rr=personRows(p.id).sort((a,b)=>(findEvent(b.event_id)?.event_date||'').localeCompare(findEvent(a.event_id)?.event_date||'')),att=rr.filter(r=>!isCancelled(r)&&r.attendance_status==='attended').map(r=>findEvent(r.event_id)?.event_date).filter(Boolean).sort(),ids=new Set(rr.map(r=>r.id));
  const body=rr.map(r=>{const e=findEvent(r.event_id);return `<tr><td><button class="text-link" data-act="open-event" data-id="${r.event_id}">${esc(eventLabel(e))}</button></td>${cell(r.applied_date)}${cell(application[r.application_status])}${cell(isCancelled(r)?'행사 취소':attendance[r.attendance_status])}${cell(paidLabel(r))}${cell(money(net(r)))}${cell(discovery[r.discovery])}${cell(r.note||'—')}</tr>`;}).join('');
  return `<section class="panel"><div class="actions">${btn('back-people','← 전체 참가자')}${state.eventId&&current()?btn('return-event','← 현재 행사'):''}</div><div class="section-head"><div><h2>${esc(p.name)}</h2><p>${esc(p.phone||'연락처 없음')}</p></div><div class="actions">${btn('edit-person','이름·연락처 수정',p.id)}${!rr.length?btn('delete-person','개인정보 삭제',p.id,'danger'):''}</div></div>${kpis([['누적 참석',att.length+'회'],['최초 참석',att[0]||'—'],['최근 참석',att.at(-1)||'—'],['누적 순수납액',money(rr.reduce((s,r)=>s+net(r),0))]])}<h3>참가 이력</h3>${table(['행사','신청일','신청','참가','결제','순수납액','인지 경로','비고'],body)}</section><section class="panel"><h2>문자 발송 이력</h2>${historyTable(state.history.filter(h=>(h.recipients||[]).some(x=>(x.registration_ids||[]).some(id=>ids.has(id)))))}</section>`;
 }
 function eventEditor(e){
  const linked={'':'직접 입력 (홈페이지에 게시하지 않음)'};for(const n of [...state.news].sort((a,b)=>(b.event_date_start||'').localeCompare(a.event_date_start||'')))linked[n.id]=n.title+' · '+(n.event_date_start||'날짜 없음')+(n.status==='cancelled'?' · 취소':n.status==='ended'?' · 종료':'')+(!n.published_at?' · 미발행':'');
  const val=e||{event_date:today(),fee_krw:'',status:'open',event_type:'other',operator_type:'studio'};
  openModal(e?'행사 정보 수정':'참가 관리 행사 추가',`<p class="muted">기존 행사 선택 시 정보를 불러옵니다. 날짜·가격은 참가 관리용으로 저장하며 공개 게시물은 변경하지 않습니다. 참가비 미정 행사는 직접 금액을 확정하세요.</p>${select('news_id','기존 모임·행사 선택 / 직접 입력',linked,val.news_id||'')}<div class="form-grid">${input('title','행사명 *',val.title,'text','required maxlength="150"')}${input('capacity','모집 정원 (미입력: 제한 없음)',val.capacity,'number','min="1" max="10000" step="1"')}${select('event_type','행사 유형',types,val.event_type)}${select('operator_type','운영 주체',operators,val.operator_type)}${input('event_date','행사일 *',val.event_date,'date','required')}${input('end_date','종료일 (기간 행사)',val.end_date,'date')}${input('start_time','시작 시간',val.start_time?.slice(0,5),'time')}${input('end_time','종료 시간',val.end_time?.slice(0,5),'time')}${select('fee_type','유·무료 구분 *',{'paid':'유료','free':'무료'},val.fee_krw===0?'free':'paid')}${input('fee_krw','기본 참가비 (원) *',val.fee_krw,'number','required min="0" max="10000000" step="1"')}${select('status','행사 상태',eventStatus,val.status)}</div>${textarea('note','행사 비고',val.note,'maxlength="2000"')}`,async v=>{if(v.fee_type==='paid'&&!(Number(v.fee_krw)>0))throw Error('유료 행사 참가비는 1원 이상이어야 합니다.');if(v.fee_type==='free')v.fee_krw=0;if(v.status==='cancelled'&&e?.status!=='cancelled'&&!confirm('모든 입금자를 전액 환불 대상으로 지정합니다. 홈페이지와 캘린더는 모임·행사에서 별도로 취소해야 합니다. 계속할까요?'))return;const r=await api('save_event',{...v,id:e?.id});closeModal();state.eventId=r.result.id;state.tab='events';state.selected.clear();await load();status('행사를 저장했습니다.','success');});
  const feeControl=()=>{const free=form.elements.fee_type.value==='free';form.elements.fee_krw.readOnly=free;if(free)form.elements.fee_krw.value='0';};
  form.elements.fee_type.onchange=feeControl;feeControl();
  form.elements.news_id.onchange=()=>{const n=state.news.find(x=>x.id===form.elements.news_id.value);if(!n)return;form.elements.title.value=n.title;form.elements.event_date.value=n.event_date_start||today();form.elements.end_date.value=n.event_date_end||'';form.elements.fee_type.value=n.price_krw===0?'free':'paid';form.elements.fee_krw.value=n.price_krw??'';form.elements.event_type.value=types[n.event_type]?n.event_type:'other';form.elements.operator_type.value=operators[n.operator_type]?n.operator_type:'other';form.elements.status.value=n.status==='cancelled'?'cancelled':n.status==='ended'?'ended':'open';feeControl();};
 }
 function personEditor(p){
  openModal('참가자 연락처 수정',`<p class="muted">이름과 연락처 변경은 이 참가자의 모든 행사 이력에 적용됩니다.</p>${input('name','참가자명 *',p.name,'text','required maxlength="80"')}${input('phone','연락처',p.phone,'tel','maxlength="40" autocomplete="off"')}`,v=>save('save_person',{id:p.id,...v}));
 }
 function regEditor(r){
  const e=r?findEvent(r.event_id):current(),p=r?findPerson(r.person_id):null,fee=e.fee_krw,displayPayment=fee>0||(r?.fee_krw||0)>0||(r?.received_krw||0)>0;
  const choices={'':'새 참가자 직접 입력'};for(const x of [...state.persons].sort((a,b)=>a.name.localeCompare(b.name,'ko')))choices[x.id]=x.name+' · '+(x.phone||'연락처 없음');
  let v=r||{applied_date:today(),application_status:'applied',attendance_status:'unknown',fee_krw:fee,received_krw:0,refund_krw:0,discovery:'unknown',application_method:'own',payment_method:''};
  openModal(r?'참가 기록 수정':'참가자 추가',`<p class="muted">${esc(eventLabel(e))} · ${fee?money(fee):'무료'}</p>${!r?select('person_id','기존 참가자 선택 (이력 연결)',choices,''):''}<div class="form-grid">${input('name','참가자명 *',p?.name,'text',r?'readonly':'required maxlength="80"')}${input('phone','연락처',p?.phone,'tel',r?'readonly':'maxlength="40" autocomplete="off"')}${select('application_status','신청 상태',application,v.application_status)}${input('applied_date','신청일 *',v.applied_date,'date','required')}${displayPayment?`${input('paid_date','결제일',v.paid_date,'date')}${select('payment_method','결제 방법',methods,v.payment_method)}${input('received_krw','실제 수납액 (원)',v.received_krw,'number','required min="0" max="10000000"')}${input('refund_krw','실제 환불액 (누적 원)',v.refund_krw,'number','required min="0" max="10000000"')}`:''}${select('attendance_status','참가 상태',attendance,v.attendance_status)}${displayPayment?`${input('fee_krw','개별 참가비 (원)',v.fee_krw,'number','required min="0" max="10000000"')}`:''}${select('discovery','인지 경로',discovery,v.discovery)}${select('application_method','신청 방법',v.application_method==='other'?{other:'기타 (기존 기록)',...appMethods}:appMethods,v.application_method)}</div>${r&&displayPayment?refundFields(r,e):''}${textarea('note','비고',v.note,'maxlength="2000"')}<p class="muted">행사 운영에 필요한 최소한의 개인정보만 기록하세요. 연락처를 받지 못한 외부 명단은 이름만 등록할 수 있습니다.</p>${!r?'<label class="inline-check"><input type="checkbox" name="keep_open"> 저장 후 계속 추가</label>':''}`,async vals=>{
   if(!displayPayment)Object.assign(vals,{fee_krw:0,received_krw:0,refund_krw:0,payment_method:'',paid_date:null});
   if(r){
    if(displayPayment&&Number(vals.refund_target)<r.refund_target&&e.status!=='cancelled'&&!confirm('환불 예정액을 낮추면 알림 금액이 변경됩니다. 저장할까요?'))return;
    await save('save_registration',{id:r.id,updated_at:r.updated_at,...vals});return;}
   const keep=vals.keep_open==='on';delete vals.keep_open;
   if(!vals.person_id&&vals.phone){const match=state.persons.find(x=>x.name.toLowerCase()===String(vals.name).trim().toLowerCase()&&x.phone===normalizePhone(vals.phone));if(match){if(!confirm('이름·연락처가 같은 기존 참가자가 있습니다. 동일인으로 연결하시겠습니까?'))throw Error('기존 참가자를 선택하거나 이름·연락처를 확인하세요.');vals.person_id=match.id;}}
   await api('add_registrations',{event_id:e.id,rows:[vals]});closeModal();await load();status('참가자를 등록했습니다.','success');if(keep)regEditor(null);
  },r?'저장':'등록');
  if(r&&displayPayment){
   for(const key of ['refund_target','received_krw','refund_krw'])form.elements[key].oninput=()=>updateRefundBalance(e);
   updateRefundBalance(e);
  }
  if(!r)form.elements.person_id.onchange=()=>{const p=findPerson(form.elements.person_id.value);form.elements.name.value=p?.name||'';form.elements.phone.value=p?.phone||'';form.elements.name.readOnly=!!p;form.elements.phone.readOnly=!!p;};
  if(v.application_method==='other'){const legacy=form.elements.application_method.querySelector('option[value="other"]');legacy.disabled=true;legacy.hidden=true;}
  const apply=()=>{const confirmed=form.elements.application_status.value==='confirmed';form.elements.attendance_status.disabled=!confirmed;if(!confirmed)form.elements.attendance_status.value='unknown';};
  form.elements.application_status.onchange=apply;apply();
  // Disabled controls are absent from FormData; the server defaults attendance to unknown.
 }
 function exportRows(e){
  const header=['참가자명','연락처','신청일','신청 상태','참가 상태','참가비','수납액','환불액','결제 방법','결제일','인지 경로','신청 방법','비고','환불 예정액','미환불액','환불 완료일','환불 메모'];
  const rr=rowsFor(e.id).map(r=>{const p=findPerson(r.person_id)||{};return [p.name||'',p.phone||'',r.applied_date,application[r.application_status],attendance[r.attendance_status],r.fee_krw,r.received_krw,r.refund_krw,methods[r.payment_method],r.paid_date||'',discovery[r.discovery],appMethodLabel(r.application_method),r.note,r.refund_target,outstanding(r),r.refund_done||'',r.refund_note]});
  JAKParticipantSheet.download([header,...rr],`${e.event_date}_${e.title.replace(/[\\/:*?"<>|]/g,'_').slice(0,60)}_참가자.xlsx`);
 }
 function importEditor(e){
  let preview=null;
  const reverse=(map,v,def)=>{if(!v)return def;const s=String(v).trim();if(Object.hasOwn(map,s))return s;const k=Object.keys(map).find(k=>map[k]===s);if(k===undefined)throw Error('지원하지 않는 항목: '+s);return k};
  const aliases={name:['참가자명','이름','성명','name'],phone:['연락처','휴대폰','전화번호','휴대폰번호','phone'],applied_date:['신청일','신청날짜','applied_date'],application_status:['신청상태','신청','application_status'],attendance_status:['참가상태','출석','참석','attendance_status'],fee_krw:['참가비','fee_krw'],received_krw:['수납액','실제수납액','received_krw'],refund_krw:['환불액','refund_krw'],payment_method:['결제방법','payment_method'],paid_date:['결제일','paid_date'],discovery:['인지경로','discovery'],application_method:['신청방법','application_method'],note:['비고','메모','note']};
  const normHead=x=>String(x??'').replace(/\s/g,'').trim().toLowerCase();
  function prepare(data){
   const [head,...lines]=data.rows;if(!head||!lines.length)throw Error('머리글과 참가자 1명 이상이 필요합니다.');
   const cols={};for(const [key,names] of Object.entries(aliases)){cols[key]=head.findIndex(h=>names.includes(normHead(h)));}
   if(cols.name<0)throw Error('첫 번째 행에 참가자명 또는 이름 열이 필요합니다.');
   const seen=new Set(),out=[],warnings=[];
   const get=(r,k)=>cols[k]>=0?String(r[cols[k]]??'').trim():'';
   const asDate=(s,def)=>{if(!s)return def;if(/^\d+(\.0+)?$/.test(s)){const n=Number(s);if(n<1||n>100000)throw Error('엑셀 날짜 값 오류');const d=new Date(Date.UTC(data.date1904?1904:1899,data.date1904?0:11,data.date1904?1:30)+n*86400000);return d.toISOString().slice(0,10);}const v=s.replace(/[./]/g,'-');const parts=v.split('-');if(parts.length!==3)throw Error('날짜는 YYYY-MM-DD 형식이어야 합니다.');const x=parts[0]+'-'+parts[1].padStart(2,'0')+'-'+parts[2].padStart(2,'0');const d=new Date(x+'T00:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==x)throw Error('날짜 오류');return x;};
   const amount=(s,def)=>{if(!s)return def;const x=Number(s.replace(/[,원\s]/g,''));if(!Number.isInteger(x)||x<0||x>10000000)throw Error('금액 오류');return x};
   for(let i=0;i<lines.length;i++){
    const row=lines[i];try{
     const name=get(row,'name');if(!name||name.length>80)throw Error('참가자명 필수 (80자 이하)');
     let phone=normalizePhone(get(row,'phone'));if(/^10\d{8}$/.test(phone)){phone='0'+phone;warnings.push(`${i+2}행: 숫자 형식의 010 번호 앞자리 0을 복원했습니다.`);}
     if(phone&&!/^\+?\d{8,15}$/.test(phone))throw Error('연락처 형식 오류');
     const key=name.toLowerCase()+'|'+phone;if(seen.has(key))throw Error('파일 내 동일 이름·연락처 중복');seen.add(key);
     const match=phone&&state.persons.find(p=>p.name.toLowerCase()===name.toLowerCase()&&p.phone===phone);
     if(match&&rowsFor(e.id).some(r=>r.person_id===match.id))throw Error('이 행사에 이미 등록된 참가자');
     const fee=e.fee_krw===0?0:amount(get(row,'fee_krw'),e.fee_krw),received=amount(get(row,'received_krw'),0),refund=amount(get(row,'refund_krw'),0);
     if(refund>received||!fee&&received)throw Error('참가비·수납액·환불액 오류');
     const a=reverse(application,get(row,'application_status'),'applied'),at=reverse(attendance,get(row,'attendance_status'),'unknown');
     if(at!=='unknown'&&a!=='confirmed')throw Error('확정자만 참가 상태 등록 가능');
     const note=get(row,'note');if(note.length>2000)throw Error('비고는 2000자 이하');
     if(!phone)warnings.push(`${i+2}행: 연락처 없음, 별도 참가자로 등록합니다.`);
     out.push({name,phone,person_id:match?.id,reuse_match:!!match,applied_date:asDate(get(row,'applied_date'),today()),application_status:a,attendance_status:at,fee_krw:fee,received_krw:received,refund_krw:refund,payment_method:reverse(methods,get(row,'payment_method'),''),paid_date:asDate(get(row,'paid_date'),null),discovery:reverse(discovery,get(row,'discovery'),'unknown'),application_method:reverse(appMethods,get(row,'application_method'),'own'),note});
    }catch(err){throw Error(`${i+2}행: ${err.message}`);}
   }
   return {out,warnings};
  }
  openModal('엑셀 일괄 등록',`<p>첫 번째 시트에 머리글과 최대 200명의 명단을 입력하세요. XLSX·CSV·TSV(3MB 이하) 또는 복사한 표를 사용할 수 있습니다.</p><div class="actions">${btn('sample-sheet','엑셀 양식 다운로드')}</div><label>엑셀 파일<input type="file" id="participant-file" accept=".xlsx,.csv,.tsv,.txt"></label><label>엑셀에서 복사·붙여넣기<textarea id="participant-paste" rows="6" placeholder="참가자명&#9;연락처&#9;신청일&#9;비고"></textarea></label><div class="actions">${btn('import-preview','등록 전 미리보기')}</div><div id="participant-import-preview" class="muted">미리보기를 먼저 확인하세요.</div>`,async()=>{if(!preview)throw Error('등록 전 미리보기를 확인하세요.');if(!confirm(`${preview.out.length}명의 참가자를 일괄 등록할까요? 이름·연락처가 일치하는 기존 참가자는 연결합니다.`))return;await api('add_registrations',{event_id:e.id,rows:preview.out});closeModal();await load();status(`${preview.out.length}명을 등록했습니다.`,'success');},'일괄 등록');
  const invalidate=()=>{preview=null;$('participant-import-preview').textContent='입력이 변경되었습니다. 미리보기를 다시 확인하세요.';};$('participant-file').onchange=invalidate;$('participant-paste').oninput=invalidate;
  state.modal.preview=async()=>{const file=$('participant-file').files[0],text=$('participant-paste').value.trim();if(file&&text)throw Error('파일 또는 붙여넣기 중 한 가지를 선택하세요.');if(!file&&!text)throw Error('등록할 명단을 입력해 주세요.');preview=prepare(file?await JAKParticipantSheet.read(file):JAKParticipantSheet.delimited(text));$('participant-import-preview').innerHTML=`<p><strong>등록 예정 ${preview.out.length}명 · 기존 참가자 연결 ${preview.out.filter(x=>x.person_id).length}명</strong></p>${preview.warnings.length?`<p>${preview.warnings.map(esc).join('<br>')}</p>`:''}${table(['참가자명','연락처','신청일','신청 상태','신청 방법','참가비','기존 연결'],preview.out.map(r=>`<tr>${cell(r.name)}${cell(r.phone||'없음')}${cell(r.applied_date)}${cell(application[r.application_status])}${cell(appMethods[r.application_method])}${cell(money(r.fee_krw))}${cell(r.person_id?'연결':'신규')}</tr>`).join(''))}`;};
 }
 function smsEditor(e,one){
  const ids=one?[one]:[...state.selected],allTemplates=orderedTemplates(state.templates),lookup={'':'직접 작성'};for(const t of allTemplates)lookup[t.id]=t.title;
  const defaultTemplate=allTemplates.find(t=>t.id===standardTemplateIds[0])||allTemplates[0];
  let checkedPreview=null;
  const renderTemplate=body=>String(body).replace(/\{(행사명|행사일|시간|참가비)\}/g,(_,field)=>({'행사명':e.title,'행사일':dates(e),'시간':times(e)||'시간 별도 안내','참가비':e.fee_krw?money(e.fee_krw):'무료'})[field]);
  const defaultTarget=ids.length?'selected':'confirmed';
  openModal('행사 안내 문자 발송',`<p><strong>${esc(eventLabel(e))}</strong></p><div class="notice">테스트 환경: 기본 모의 발송이며 실제 SMS를 보내지 않습니다. 기존 홍보 문자·수신거부 기록은 변경하지 않습니다. 신청한 행사에 관한 운영 안내만 작성하세요.</div>${select('target','발송 대상',targets,defaultTarget)}<p class="muted">선택 대상 ${ids.length}명 · 전화번호가 같으면 1회만 발송</p>${select('template','문자 템플릿',lookup,defaultTemplate?.id||'')}${textarea('message','발송 내용 *',renderTemplate(defaultTemplate?.body||'[작가작업실 JEJU]\n'),'required maxlength="1000" rows="7"')}<div id="participant-bytes" class="muted"></div>${select('mode','발송 방식',{'simulation':'모의 발송 (실제 문자 없음)','live':'승인된 테스트 번호 실제 발송'},'simulation')}<label class="inline-check"><input type="checkbox" name="confirm_noncommercial" required> 신청한 행사에 필요한 비광고성 안내이며 홍보·구매 권유를 포함하지 않습니다.</label><label class="inline-check"><input type="checkbox" name="ack_duplicate"> 동일 안내 발송 이력이 있는 경우에도 재발송합니다.</label><div class="actions">${btn('sms-preview','발송 대상 확인')}</div><div id="participant-sms-preview" class="muted">발송 전에 대상과 내용을 확인하세요.</div>`,async v=>{
   if(!checkedPreview||checkedPreview.key!==JSON.stringify([v.target,v.message,v.mode]))throw Error('발송 대상 확인을 다시 실행하세요.');
   if(!checkedPreview.result.recipient_count)throw Error('발송할 유효한 번호가 없습니다.');
   if(v.mode==='live'&&!checkedPreview.result.live_available)throw Error('실제 발송은 승인된 테스트 번호에만 가능합니다.');
   if(checkedPreview.result.previous&&!v.ack_duplicate)throw Error('동일 안내 이력이 있습니다. 재발송 여부를 확인해 주세요.');
   if(!confirm(`${checkedPreview.result.recipient_count}개 번호에 ${v.mode==='live'?'실제 문자 발송':'모의 발송'}을 진행할까요?`))return;
   const r=await api('sms_send',{event_id:e.id,target:v.target,ids,message:v.message,mode:v.mode,request_id:checkedPreview.requestId,confirm_noncommercial:v.confirm_noncommercial==='on',ack_duplicate:v.ack_duplicate==='on'});
   closeModal();await load();status(`${smsStatus[r.status]||r.status} · ${r.recipient_count}개 번호` ,r.status==='simulated'||r.status==='accepted'?'success':'error');
  },'확인 후 발송');
  const invalidate=()=>{checkedPreview=null;$('participant-sms-preview').textContent='내용이 변경되었습니다. 발송 대상을 다시 확인하세요.';$('participant-bytes').textContent=new TextEncoder().encode(form.elements.message.value).length+' bytes (실제 발송 유형·요금은 공급자 기준)';};
  form.elements.template.onchange=()=>{const t=allTemplates.find(t=>t.id===form.elements.template.value);if(t)form.elements.message.value=renderTemplate(t.body);invalidate();};
  form.elements.target.onchange=invalidate;form.elements.mode.onchange=invalidate;form.elements.message.oninput=invalidate;invalidate();
  state.modal.preview=async()=>{const v=values();const r=await api('sms_preview',{event_id:e.id,target:v.target,ids,message:v.message,mode:v.mode});checkedPreview={key:JSON.stringify([v.target,v.message,v.mode]),result:r,requestId:crypto.randomUUID()};$('participant-sms-preview').innerHTML=`<p><strong>대상 ${r.chosen}명 → 유효 번호 ${r.recipient_count}개</strong> · 연락처 제외 ${r.invalid}명 · 번호 중복 ${r.duplicate_numbers}명</p><p>${r.previous?'동일 내용 발송 이력 '+r.previous+'건 · 재발송 확인 필요':'동일 내용 발송 이력 없음'}</p><p>${r.live_available?'승인된 테스트 번호 실제 발송 가능':'실제 발송 제한: 모의 발송 가능'}</p>${table(['참가자','연락처'],r.recipients.map(x=>`<tr>${cell(x.names.join(', '))}${cell(x.masked)}</tr>`).join(''))}`;};
 }
 function templateList(){
  openModal('문자 템플릿 관리',`<p class="muted">기본 안내 3종 및 사용자 템플릿을 관리합니다. 직접 추가·수정할 수 있습니다. 치환 항목: {행사명}, {행사일}, {시간}, {참가비}.</p>${btn('template-new','+ 템플릿 추가','','primary')}${table(['템플릿','관리'],orderedTemplates(state.templates).map(t=>`<tr>${cell(t.title)}<td>${btn('template-edit','수정',t.id)} ${btn('template-delete','삭제',t.id,'danger')}</td></tr>`).join(''))}`,null);
 }
 function templateEditor(t){openModal(t?'템플릿 수정':'템플릿 추가',`${input('title','템플릿 제목 *',t?.title,'text','required maxlength="80"')}${textarea('body','문자 내용 *',t?.body||'[작가작업실 JEJU]\n{행사명} 안내\n{행사일} {시간}','required maxlength="1000" rows="7"')}<p class="muted">치환 항목: {행사명}, {행사일}, {시간}, {참가비}.</p>`,async v=>{await api('save_template',{...v,id:t?.id});closeModal();await load();templateList();});}
 function historyDetail(id){const h=state.history.find(x=>x.id===id);if(!h)return;openModal('문자 발송 상세',`<p>${esc(eventLabel(findEvent(h.event_id)))} · ${esc(smsStatus[h.status]||h.status)} · ${h.mode==='simulation'?'모의 발송':'실제 발송'}</p><pre class="message-preview">${esc(h.message)}</pre><p class="muted">솔라피 접수는 실제 수신 성공을 뜻하지 않습니다. 결과가 불명확하면 재발송 전 공급자 이력을 확인하세요.</p>${table(['참가자','연락처','처리 상태'],(h.recipients||[]).map(x=>`<tr>${cell((x.registration_ids||[]).map(id=>findPerson(findReg(id)?.person_id)?.name||'삭제된 참가 기록').join(', '))}${cell(x.masked)}${cell(smsStatus[x.status]||x.status)}</tr>`).join(''))}`,null);}
 function selectedCount(){const el=$('participant-selected-count');if(el)el.textContent=state.selected.size+'명 선택';}
 document.addEventListener('click',ev=>{
  const el=ev.target.closest('[data-act]');if(!el)return;ev.preventDefault();if(state.busy)return;const a=el.dataset.act,id=el.dataset.id;
  run(async()=>{
   switch(a){
    case 'refunds':state.tab='refunds';state.refundNews='';state.eventId=null;state.selected.clear();await load();break;
    case 'reload':await load();break;
    case 'events':state.tab='events';state.eventId=null;state.selected.clear();render();break;
    case 'people':state.tab='people';state.personId=null;render();break;
    case 'open-event':state.eventId=id;state.tab='events';state.regSearch='';state.regStatus='';state.selected.clear();render();break;
    case 'back-events':state.eventId=null;state.selected.clear();render();break;
    case 'clear-events':state.filters={month:'',type:'',status:'',q:''};render();break;
    case 'open-person':state.personId=id;state.tab='people';render();break;
    case 'back-people':state.personId=null;render();break;
    case 'return-event':state.tab='events';render();break;
    case 'new-event':eventEditor(null);break;
    case 'edit-event':eventEditor(findEvent(id));break;
    case 'delete-event':if(confirm('참가 기록이 없는 이 행사를 삭제할까요?')){await api('delete_event',{id});state.eventId=null;await load();status('행사를 삭제했습니다.','success');}break;
    case 'new-reg':regEditor(null);break;
    case 'edit-reg':regEditor(findReg(id));break;
    case 'delete-reg':if(confirm('참가 기록을 삭제할까요? 취소 이력을 보존하려면 신청 상태를 취소로 변경하세요.')){await api('delete_registration',{id});state.selected.delete(id);await load();status('참가 기록을 삭제했습니다.','success');}break;
    case 'edit-person':personEditor(findPerson(id));break;
    case 'delete-person':if(confirm('참가 기록이 없는 이 참가자의 개인정보를 삭제할까요?')){await api('delete_person',{id});state.personId=null;await load();status('참가자를 삭제했습니다.','success');}break;
    case 'select-visible':for(const x of app.querySelectorAll('[data-check]')){x.checked=true;state.selected.add(x.dataset.check);}selectedCount();break;
    case 'clear-selected':state.selected.clear();for(const x of app.querySelectorAll('[data-check]'))x.checked=false;selectedCount();break;
    case 'bulk-confirmed':case 'bulk-attended':case 'bulk-absent':case 'bulk-paid':if(!state.selected.size)throw Error('참가자를 선택하세요.');if(confirm(`${state.selected.size}명에 대해 ${el.textContent.trim()} 처리할까요? 적용 조건에 해당하는 기록만 변경합니다.`)){const r=await api('bulk',{event_id:state.eventId,ids:[...state.selected],action:a.slice(5)});await load();status(`${r.result}건을 변경했습니다.`,'success');}break;
    case 'export':exportRows(current());break;
    case 'import':importEditor(current());break;
    case 'sample-sheet':JAKParticipantSheet.download([['참가자명','연락처','신청일','신청 상태','신청 방법','인지 경로','비고']], '참가자_등록양식.xlsx');break;
    case 'import-preview':case 'sms-preview':modalError('');await state.modal?.preview?.();break;
    case 'sms':smsEditor(current(),null);break;
    case 'sms-one':smsEditor(current(),id);break;
    case 'templates':templateList();break;
    case 'template-new':templateEditor(null);break;
    case 'template-edit':templateEditor(state.templates.find(t=>t.id===id));break;
    case 'template-delete':if(confirm('이 템플릿을 삭제할까요? 기존 발송 이력은 유지됩니다.')){await api('delete_template',{id});await load();templateList();}break;
    case 'history-detail':historyDetail(id);break;
    case 'close-modal':closeModal();break;
   }
  });
 });
 app.addEventListener('change',ev=>{
  const el=ev.target;
  if(el.dataset.check){if(el.checked)state.selected.add(el.dataset.check);else state.selected.delete(el.dataset.check);selectedCount();return;}
  if(el.dataset.regStatus||el.dataset.attendance){
   const r=findReg(el.dataset.regStatus||el.dataset.attendance);if(!r)return;
   const next={...r};
   if(el.dataset.regStatus){next.application_status=el.value;if(el.value!=='confirmed')next.attendance_status='unknown';}
   else next.attendance_status=el.value;
   run(async()=>{try{await api('save_registration',next);await load();status('상태를 변경했습니다.','success');}catch(e){render();throw e;}});
  }
 });
 app.addEventListener('submit',ev=>{ev.preventDefault();const v=Object.fromEntries(new FormData(ev.target).entries());if(ev.target.id==='event-filters')state.filters=v;if(ev.target.id==='reg-filters'){state.regSearch=v.q;state.regStatus=v.status;}if(ev.target.id==='person-filters')state.personSearch=v.q;render();});
 form.addEventListener('submit',ev=>{ev.preventDefault();if(state.modal?.onSubmit)run(async()=>{modalError('');await state.modal.onSubmit(values());});});
 $('participant-login-form').addEventListener('submit',ev=>{ev.preventDefault();run(async()=>{const v=Object.fromEntries(new FormData(ev.target));const r=await fetch('/api/admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'login',...v})});const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(Error(d.error||'로그인 실패'),{status:r.status});if(!session.save(d.token,d.expires_in,d.refresh_token))throw Error('로그인 세션을 저장할 수 없습니다.');ev.target.reset();await load();status('');});});
 $('participant-logout').addEventListener('click',()=>{showLogin();status('로그아웃되었습니다.');});
 dialog.addEventListener('cancel',()=>{state.modal=null;});
 window.addEventListener('focus',()=>{if(!app.hidden&&!state.busy&&!dialog.open&&state.tab==='refunds')run(load);});
 if(session.read())run(async()=>{await load();});else showLogin();
})();
