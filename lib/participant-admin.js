'use strict';
module.exports=async function participantHandler(req,res){
 const {root,key,query,send,admin}=require('./core');
 if(root()!=='https://qrbavxempotptnmflqoq.supabase.co')return send(res,403,{error:'테스트 환경에서만 사용합니다.'});
 const invalid=(msg)=>{throw Object.assign(Error(msg),{status:400})};
 const uid=v=>{if(typeof v!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v))invalid('ID를 확인해 주세요.');return v};
 const txt=(v,max,required=false)=>{if(v==null)v='';if(typeof v!=='string'||v.trim().length>max||(required&&!v.trim()))invalid('입력 내용을 확인해 주세요.');return v.trim()};
 const pick=(v,opts,def)=>{v=v??def;if(!opts.includes(v))invalid('선택 항목을 확인해 주세요.');return v};
 const num=(v,lo=0,hi=10000000)=>{if(v==null||v==='')invalid('금액 또는 인원을 입력해 주세요.');const n=Number(v);if(!Number.isInteger(n)||n<lo||n>hi)invalid('숫자 범위를 확인해 주세요.');return n};
 const date=(v,required=false)=>{if(!v&&!required)return null;if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))invalid('날짜를 확인해 주세요.');const d=new Date(v+'T00:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==v)invalid('날짜를 확인해 주세요.');return v};
 const time=v=>{if(!v)return null;if(typeof v!=='string'||!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(v))invalid('시간을 확인해 주세요.');return v.slice(0,5)};
 const phone=v=>{const s=txt(v,40).replace(/[\s().-]/g,'');if(s&&!/^\+?\d{8,15}$/.test(s))invalid('연락처 형식을 확인해 주세요.');return s||null};
 const people=b=>({name:txt(b.name,80,true),phone:phone(b.phone)});
 const reg=(b,existing=null)=>{
  const fee=num(b.fee_krw??0),received=num(b.received_krw??0),refund=num(b.refund_krw??0);
  if(refund>received||(fee===0&&received>0))invalid('참가비·수납액·환불액을 확인해 주세요.');
  const application_status=pick(b.application_status,['applied','confirmed','cancelled'],'applied');
  const attendance_status=pick(b.attendance_status,['unknown','attended','absent'],'unknown');
  if(attendance_status!=='unknown'&&application_status!=='confirmed')invalid('참가 확정자만 참석 여부를 등록할 수 있습니다.');
  const requestedMethod=b.application_method??existing?.application_method??'own';
  const application_method=requestedMethod==='other'&&existing?.application_method==='other'?'other':pick(requestedMethod,['own','naver','daangn'],'own');
  return {applied_date:date(b.applied_date,true),application_status,attendance_status,fee_krw:fee,received_krw:received,refund_krw:refund,
  payment_method:pick(b.payment_method,['','transfer','card','cash','other'],''),paid_date:date(b.paid_date),discovery:pick(b.discovery,['unknown','daangn','instagram','threads','naver','google','website','kakao','referral','walkin','other'],'unknown'),application_method,note:txt(b.note,2000)};
 };
 try{
  const token=await admin(req);
  const q=(path,method='GET',body)=>query('/rest/v1/'+path,method,body,token);
  const all=async(path)=>{const out=[];for(let offset=0;offset<50000;offset+=500){const p=await q(path+(path.includes('?')?'&':'?')+'limit=500&offset='+offset);if(!Array.isArray(p))throw Error('조회 오류');out.push(...p);if(p.length<500)return out;}throw Object.assign(Error('조회 건수가 너무 많습니다.'),{status:413});};
  const one=async(table,id)=>{const rows=await q(table+'?id=eq.'+uid(id)+'&select=*');if(!rows?.length)throw Object.assign(Error('등록 정보를 찾을 수 없습니다.'),{status:404});return rows[0]};
  const patch=async(table,id,b)=>{const r=await q(table+'?id=eq.'+uid(id)+'&select=*','PATCH',b);if(!r?.length)throw Object.assign(Error('등록 정보를 찾을 수 없습니다.'),{status:404});return r[0]};
  if(req.method==='GET'){
   const [news,events,persons,registrations,templates,history,refundHistory]=await Promise.all([
    all('news_posts?select=id,title,event_date_start,event_date_end,event_type,operator_type,price_krw,status,published_at,studio_event_control(cancelled)&order=id.asc'),
    all('participant_events?select=*&order=event_date.desc,id.asc'),
    all('participant_people?select=*&order=id.asc'),all('participant_registrations?select=*&order=id.asc'),
    all('participant_sms_templates?select=*&order=created_at.asc,id.asc'),
    all('participant_sms_history?select=*&order=created_at.desc,id.asc'),all('studio_refund_history?select=registration_id,before_values,after_values,changed_at&order=changed_at.desc,id.asc')]);
   for(const n of news){const c=n.studio_event_control;if((Array.isArray(c)?c[0]:c)?.cancelled)n.status='cancelled';delete n.studio_event_control;}
   return send(res,200,{news,events,persons,registrations,templates,history,refundHistory});
  }
  if(req.method!=='POST')return send(res,405,{error:'지원하지 않는 요청입니다.'});
  const b=req.body||{};
  let result;
  switch(b.op){
   case 'save_event':{
    const news_id=b.news_id?uid(b.news_id):null;
    const previous=b.id?await one('participant_events',b.id):null;
    if(news_id&&!((await q('news_posts?select=id&id=eq.'+news_id))?.length))invalid('연결할 행사가 존재하지 않습니다.');
    const event_date=date(b.event_date,true),end_date=date(b.end_date),start_time=time(b.start_time),end_time=time(b.end_time);
    if(end_date&&end_date<event_date)invalid('종료일은 시작일 이후여야 합니다.');
    if(start_time&&end_time&&end_time<=start_time&&(!end_date||end_date===event_date))invalid('종료 시간은 시작 시간 이후여야 합니다.');
    const data={news_id,source:news_id||previous?.source==='linked'?'linked':'manual',title:txt(b.title,150,true),event_date,end_date,start_time,end_time,event_type:pick(b.event_type,['reading','writing','exhibition','themed','special','other'],'other'),operator_type:pick(b.operator_type,['studio','rental','other'],'studio'),fee_krw:num(b.fee_krw),capacity:b.capacity==null||b.capacity===''?null:num(b.capacity,1,10000),status:pick(b.status,['open','closed','ended','cancelled'],'open'),note:txt(b.note,2000)};
    result=b.id?await patch('participant_events',b.id,data):(await q('participant_events?select=*','POST',data))[0];break;}
   case 'delete_event':{await one('participant_events',b.id);await q('participant_events?id=eq.'+uid(b.id),'DELETE');break;}
   case 'add_registrations':{
    const ev=await one('participant_events',b.event_id);
    if(!Array.isArray(b.rows)||!b.rows.length||b.rows.length>200)invalid('한 번에 1~200명 등록할 수 있습니다.');
    const rows=b.rows.map(r=>{
     if(!r||typeof r!=='object')invalid('등록 내용을 확인해 주세요.');
     const fields=reg({...r,fee_krw:ev.fee_krw===0?0:r.fee_krw??ev.fee_krw});
     return {...fields,...(r.person_id?{person_id:uid(r.person_id)}:people(r)),reuse_match:r.reuse_match===true};
    });
    result=await q('rpc/participant_register_batch','POST',{p_event:ev.id,p_rows:rows});break;}
   case 'save_registration':{
    const existing=await one('participant_registrations',b.id);
    // Keep agreed fees and recorded payments independent of later event price changes.
    const data=reg(b,existing);
    if(b.updated_at&&existing.updated_at!==b.updated_at)invalid('기록이 변경됐습니다. 새로고침 후 확인해 주세요.');
    if(b.refund_target!=null){
     data.refund_target=num(b.refund_target);
     if(data.refund_target>data.received_krw)invalid('환불 예정액은 수납액 이하여야 합니다.');
     if(data.refund_krw>data.refund_target)data.refund_target=data.refund_krw;
     data.refund_note=txt(b.refund_note,1000);data.refund_done=date(b.refund_done);
    }
    const rows=await q('participant_registrations?id=eq.'+existing.id+'&updated_at=eq.'+encodeURIComponent(existing.updated_at)+'&select=*','PATCH',data);
    if(!rows.length)invalid('기록이 변경됐습니다. 새로고침 후 확인해 주세요.');
    result=rows[0];break;}
   case 'delete_registration':{await one('participant_registrations',b.id);await q('participant_registrations?id=eq.'+uid(b.id),'DELETE');break;}
   case 'save_person':{await one('participant_people',b.id);result=await patch('participant_people',b.id,people(b));break;}
   case 'delete_person':{await one('participant_people',b.id);await q('participant_people?id=eq.'+uid(b.id),'DELETE');break;}
   case 'bulk':{
    if(!Array.isArray(b.ids)||!b.ids.length||b.ids.length>200||new Set(b.ids).size!==b.ids.length)invalid('선택 인원을 확인해 주세요.');
    result=await q('rpc/participant_bulk_update','POST',{p_event:uid(b.event_id),p_ids:b.ids.map(uid),p_action:pick(b.action,['confirmed','attended','absent','paid'])});break;}
   case 'save_template':{const data={title:txt(b.title,80,true),body:txt(b.body,1000,true)};result=b.id?await patch('participant_sms_templates',b.id,data):(await q('participant_sms_templates?select=*','POST',data))[0];break;}
   case 'delete_template':{await one('participant_sms_templates',b.id);await q('participant_sms_templates?id=eq.'+uid(b.id),'DELETE');break;}
   case 'sms_preview':
   case 'sms_send':{
    const response=await fetch(root()+'/functions/v1/studio-participant-sms',{method:'POST',headers:{apikey:key(),Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action:b.op==='sms_preview'?'preview':'send',event_id:uid(b.event_id),target:b.target,ids:b.ids,message:b.message,mode:b.mode,request_id:b.request_id,ack_duplicate:b.ack_duplicate,confirm_noncommercial:b.confirm_noncommercial}),signal:AbortSignal.timeout(25000)});
    const payload=await response.json().catch(()=>({error:'문자 서비스 응답을 확인하지 못했습니다.'}));
    return send(res,response.status,payload);}
   default:invalid('지원하지 않는 작업입니다.');
  }
  return send(res,200,{ok:true,result});
 }catch(e){
  const status=Number(e.status)||500;
  // Do not return database error details containing contact data.
  const friendly=status===409?'이미 등록된 정보이거나 연결된 참가 기록이 있습니다.':status>=500?'참가자 관리 요청을 처리하지 못했습니다.':status===401?'다시 로그인해 주세요.':status===403?'관리자 권한이 없습니다.':status===400&&/duplicate key|violates|invalid input|invalid syntax/i.test(e.message)?'중복 또는 올바르지 않은 입력입니다.':e.message;
  return send(res,status,{error:friendly});
 }
};
