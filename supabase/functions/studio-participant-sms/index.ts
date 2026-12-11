import { createClient } from "npm:@supabase/supabase-js@2.58.0";
const PROJECT_URL=Deno.env.get("SUPABASE_URL")||"";
const EXPECTED="https://qrbavxempotptnmflqoq.supabase.co";
const ORIGIN="https://jakgastudio-temp.vercel.app";
const secretKey=()=>{try{const k=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}");if(k.default)return k.default}catch{}return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||""};
const SENDER=(Deno.env.get("SOLAPI_SENDER")||"").replace(/\D/g,"");
const API_KEY=Deno.env.get("SOLAPI_API_KEY")||"";
const API_SECRET=Deno.env.get("SOLAPI_API_SECRET")||"";
const READY=!!(API_KEY&&API_SECRET&&/^0\d{8,10}$/.test(SENDER));
const ALLOW=new Set((Deno.env.get("PARTICIPANT_SMS_TEST_ALLOWLIST")||"").split(",").map(x=>x.replace(/\D/g,"")).filter(x=>/^01[016789]\d{7,8}$/.test(x)));
const LIVE=READY&&Deno.env.get("PARTICIPANT_SMS_TEST_LIVE")==="true"&&ALLOW.size>0;
const uuid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const hex=b=>Array.from(new Uint8Array(b)).map(x=>x.toString(16).padStart(2,"0")).join("");
const response=(payload,status=200)=>new Response(JSON.stringify(payload),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","Access-Control-Allow-Origin":ORIGIN,"Vary":"Origin"}});
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
const hash=async s=>hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)));
async function signedAuth(){
 const salt=hex(crypto.getRandomValues(new Uint8Array(16))),date=new Date().toISOString();
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(API_SECRET),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const sig=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(date+salt));
 return "HMAC-SHA256 apiKey="+API_KEY+", date="+date+", salt="+salt+", signature="+hex(sig);
}
function checked(result){if(result.error)fail("참가자 문자 데이터를 처리하지 못했습니다.",503);return result.data}
function masked(p){return p.slice(0,3)+"-****-"+p.slice(-4)}
async function authorizeAdmin(request,client){
 const auth=String(request.headers.get("Authorization")||"");
 if(!auth.startsWith("Bearer "))fail("관리자 로그인이 필요합니다.",401);
 const {data,error}=await client.auth.getUser(auth.slice(7));
 if(error||!data?.user?.id)fail("관리자 인증 실패",401);
 const role=checked(await client.from("news_admins").select("user_id").eq("user_id",data.user.id).maybeSingle());
 if(!role)fail("관리자 권한이 없습니다.",403);return data.user.id;
}
async function selectTargets(client,eventId,target,ids){
 const event=checked(await client.from("participant_events").select("id,title,fee_krw").eq("id",eventId).maybeSingle());
 if(!event)fail("행사를 찾을 수 없습니다.",404);
 const rows=[];
 for(let offset=0;offset<20000;offset+=500){
  const page=checked(await client.from("participant_registrations").select("id,application_status,fee_krw,received_krw,refund_krw,person:participant_people(name,phone)").eq("event_id",eventId).order("id").range(offset,offset+499));
  rows.push(...page);if(page.length<500)break;if(offset===19500)fail("대상이 너무 많습니다.",413);
 }
 let chosen;
 const confirmed=r=>r.application_status==="confirmed",paid=r=>r.fee_krw>0&&r.received_krw-r.refund_krw>=r.fee_krw;
 switch(target){
  case "selected":if(!Array.isArray(ids)||!ids.length||ids.length>200||ids.some(x=>!uuid(x))||new Set(ids).size!==ids.length)fail("선택한 참가자를 확인해 주세요.");chosen=rows.filter(x=>ids.includes(x.id));if(chosen.length!==ids.length)fail("선택한 참가자가 행사 명단에 없습니다.");break;
  case "confirmed":chosen=rows.filter(confirmed);break;
  case "paid":chosen=rows.filter(r=>confirmed(r)&&paid(r));break;
  case "unpaid":chosen=rows.filter(r=>confirmed(r)&&r.fee_krw>0&&!paid(r));break;
  case "waiting":chosen=rows.filter(r=>r.application_status==="waiting");break;
  case "all":chosen=rows.filter(r=>r.application_status!=="cancelled");break;
  case "cancelled":chosen=rows.filter(r=>r.application_status==="cancelled");break;
  default:fail("발송 대상 유형을 확인해 주세요.");
 }
 const grouped=new Map();let invalid=0;
 for(const r of chosen){
  const phone=String(r.person?.phone||"").replace(/\D/g,"");
  if(!/^01[016789]\d{7,8}$/.test(phone)){invalid++;continue;}
  if(!grouped.has(phone))grouped.set(phone,{phone,registration_ids:[],names:[]});
  const g=grouped.get(phone);g.registration_ids.push(r.id);g.names.push(r.person?.name||"");
 }
 return {event,chosen:chosen.length,invalid,duplicates:chosen.length-invalid-grouped.size,groups:Array.from(grouped.values())};
}
async function main(request){
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers:{"Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"authorization, apikey, content-type","Vary":"Origin"}});
 if(request.method!=="POST")return response({error:"지원하지 않는 요청입니다."},405);
 if(PROJECT_URL!==EXPECTED||!secretKey())return response({error:"테스트 프로젝트 설정 오류"},503);
 try{
  const client=createClient(PROJECT_URL,secretKey(),{auth:{autoRefreshToken:false,persistSession:false}});
  const userId=await authorizeAdmin(request,client);
  const body=await request.json();
  if(!uuid(body.event_id)||!["preview","send"].includes(body.action))fail("행사와 작업을 확인해 주세요.");
  const message=String(body.message||"").trim();
  if(!message||message.length>1000||!message.startsWith("[작가작업실 JEJU]"))fail("발신자 표기와 1~1000자 안내 내용을 확인해 주세요.");
  const digest=await hash(message);
  const {groups,chosen,invalid,duplicates}=await selectTargets(client,body.event_id,body.target,body.ids);
  const mode=body.mode==="live"?"live":"simulation";
  const prior=checked(await client.from("participant_sms_history").select("id,status,recipients").eq("event_id",body.event_id).eq("message_hash",digest).eq("mode",mode).limit(100));
  const previous=prior.filter(x=>x.status!=="failed"&&x.recipients.some(r=>groups.some(g=>r.registration_ids?.some(id=>g.registration_ids.includes(id))))).length;
  const eligible=groups.length>0&&groups.every(g=>ALLOW.has(g.phone))&&groups.length<=20;
  const preview={chosen,recipient_count:groups.length,invalid,duplicate_numbers:duplicates,previous,live_available:LIVE&&eligible,simulation:true,recipients:groups.slice(0,200).map(g=>({names:g.names,masked:masked(g.phone),registration_ids:g.registration_ids}))};
  if(body.action==="preview")return response(preview);
  if(!uuid(body.request_id)||body.confirm_noncommercial!==true)fail("발송 확인 정보가 필요합니다.");
  if(!groups.length||groups.length>200)fail("유효한 발송 대상은 1~200개 번호여야 합니다.");
  if(previous&&!body.ack_duplicate)fail("같은 내용을 보낸 이력이 있습니다. 중복 발송을 확인해 주세요.",409);
  if(mode==="live"&&(!LIVE||!eligible))fail("실제 발송은 승인된 테스트 번호에서만 가능합니다. 현재는 모의 발송을 사용해 주세요.",403);
  const entries=groups.map(g=>({registration_ids:g.registration_ids,masked:masked(g.phone),status:"preparing"}));
  const prep=await client.from("participant_sms_history").insert({request_id:body.request_id,event_id:body.event_id,created_by:userId,message,message_hash:digest,target:body.target,mode,status:"preparing",recipients:entries}).select("id").single();
  if(prep.error){if(prep.error.code==="23505")fail("이미 처리한 발송 요청입니다. 이력을 확인해 주세요.",409);fail("발송 기록을 생성하지 못했습니다.",503)}
  let status="simulated",summary={requested:groups.length},resultEntries=entries.map(e=>({...e,status:"simulated"}));
  if(mode==="live"){
   status="unknown";resultEntries=entries.map(e=>({...e,status:"unknown"}));
   try{
    const r=await fetch("https://api.solapi.com/messages/v4/send-many/detail",{method:"POST",headers:{Authorization:await signedAuth(),"Content-Type":"application/json"},body:JSON.stringify({messages:groups.map(g=>({to:g.phone,from:SENDER,text:message,autoTypeDetect:true}))}),signal:AbortSignal.timeout(15000)});
    const data=await r.json().catch(()=>({}));const c=data.count||{};
    const accepted=Number(c.sentSuccess||0)+Number(c.sentPending||0),failed=Number(c.sentFailed||0);
    summary={requested:groups.length,http_status:r.status,accepted,failed,group_id:typeof data.groupId==="string"?data.groupId:null};
    // Aggregate provider acceptance is not delivery. Mixed outcomes remain unknown per recipient.
    if(r.ok&&accepted>=groups.length&&failed===0){status="accepted";resultEntries=entries.map(e=>({...e,status:"accepted"}))}
    else if(r.ok&&failed>=groups.length&&accepted===0){status="failed";resultEntries=entries.map(e=>({...e,status:"failed"}))}
   }catch{summary={requested:groups.length,provider_response:"unknown"}}
  }
  const final=await client.from("participant_sms_history").update({status,recipients:resultEntries,provider_summary:summary,completed_at:new Date().toISOString()}).eq("id",prep.data.id).select("id").single();
  if(final.error)fail("발송 결과 기록이 확인되지 않습니다. 중복 발송하지 말고 이력을 먼저 확인하세요.",503);
  return response({ok:true,id:prep.data.id,status,recipient_count:groups.length,invalid,duplicate_numbers:duplicates,mode});
 }catch(e){const status=Number(e.status)||500;return response({error:status>=500&&status!==503?"문자 요청 처리 실패":e.status?e.message:"문자 요청 처리 실패"},status)}
}
Deno.serve(main);
