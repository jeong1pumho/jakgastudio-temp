const {query,send,admin,root,key}=require('../core');
const {notify}=require('../indexnow');
const {publicImages}=require('../book-image');
const {origin}=require('../seo');
const {cleanHtml}=require('../rich');
const {bookText,richMarker,bookFields,packRecommendation}=require('../book-recommendation');
const uuid=/^[a-f0-9]{8}-[a-f0-9-]{27}$/i;
function validate(b){
 const title=String(b.title||'').trim(), raw=String(b.recommendation||'').trim();
 const rich=b.recommendation_format==='html'||raw.startsWith(richMarker);
 const recommendation=rich?richMarker+cleanHtml(raw.startsWith(richMarker)?raw.slice(richMarker.length):raw):raw;
 if(!title||title.length>150||!bookText(recommendation)||recommendation.length>5000)throw Object.assign(Error('책 제목과 추천 내용을 입력해 주세요. 제목 150자, 추천 내용은 서식을 포함해 5,000자 이내입니다.'),{status:400});
 const label=String(b.recommendation_label??'').trim();
 if(label.length>150)throw Object.assign(Error('추천 표기는 150자 이내로 입력해 주세요.'),{status:400});
 const prefix=root()+'/storage/v1/object/public/book-media/books/';
 const managed=root()+'/storage/v1/object/authenticated/book-originals/';
 const supported=x=>typeof x==='string'&&(x.startsWith(prefix)&&!x.includes('..')&&x.length<1000||
  root()==='https://qrbavxempotptnmflqoq.supabase.co'&&x.startsWith(managed)&&/^[a-f0-9-]{36}\.jpg$/i.test(x.slice(managed.length)));
 if(!Array.isArray(b.images)||b.images.length<1||b.images.length>20||!b.images.every(supported))throw Object.assign(Error('정사각형 사진을 1~20장 등록해 주세요.'),{status:400});
 const order=Number(b.sort_order);if(!Number.isSafeInteger(order)||Math.abs(order)>1000000)throw Object.assign(Error('노출 순서를 확인해 주세요.'),{status:400});
 const photo_edits={};
 if(b.photo_edits!==undefined){
  if(!b.photo_edits||typeof b.photo_edits!=='object'||Array.isArray(b.photo_edits))throw Object.assign(Error('크롭 정보 오류'),{status:400});
  for(const src of b.images){const m=b.photo_edits[src];if(!m)continue;
   if(!/^[a-f0-9-]{36}\.(jpg|png|webp)$/.test(m.name||'')||!Array.isArray(m.settings)||m.settings.length!==3||!m.settings.every((v,i)=>typeof v==='number'&&Number.isFinite(v)&&v>=(i===2?10:0)&&v<=100))throw Object.assign(Error('크롭 정보 오류'),{status:400});
   photo_edits[src]={name:m.name,settings:m.settings};
  }
 }
 return {title,recommendation:b.recommendation_label===undefined?recommendation:packRecommendation(label,recommendation),images:b.images,...(b.photo_edits!==undefined?{photo_edits}:{}),sort_order:order,published:b.published===true,updated_at:new Date().toISOString()};
}
function displayBook(item){
 const {title,label,body}=bookFields(item);
 return {...item,title,recommendation_label:label,recommendation:body};
}
module.exports=async(req,res)=>{try{
 if(req.method==='GET'&&req.query?.admin!=='1'){
  const items=await query('/rest/v1/recommended_books?published=eq.true&order=sort_order.desc,created_at.desc&limit=100');
  return send(res,200,{items:items.map(({photo_edits,...item})=>displayBook({
   ...item,images:publicImages(item).map(path=>origin(req)+path)
  }))});
 }
 const token=await admin(req);
 if(req.method==='POST'&&req.query?.action==='cleanup'){
  if(root()!=='https://qrbavxempotptnmflqoq.supabase.co'){
   return send(res,403,{error:'테스트 저장소에서만 도서 사진을 정리할 수 있습니다.'});
  }
  const [job]=await query('/rest/v1/rpc/claim_test_book_cleanup','POST',{},token);
  if(!job)return send(res,200,{status:'empty'});
  const path=job.bucket==='book-media'?/^books\/[a-f0-9-]{36}\.(jpg|png|webp)$/:/^[a-f0-9-]{36}\.(jpg|png|webp)$/;
  if(!['book-media','book-originals'].includes(job.bucket)||!path.test(job.name)){
   return send(res,500,{error:'정리 대상 경로를 확인할 수 없습니다.'});
  }
  await fetch(root()+'/storage/v1/object/'+job.bucket,{
   method:'DELETE',headers:{apikey:key(),Authorization:'Bearer '+token,'Content-Type':'application/json'},
   body:JSON.stringify({prefixes:[job.name]}),signal:AbortSignal.timeout(20000)
  }).catch(()=>null);
  const cleared=await query('/rest/v1/rpc/finish_test_book_cleanup','POST',{id:job.id,token:job.token},token);
  return send(res,cleared?200:503,{status:cleared?'cleared':'retry'});
 }
 if(req.method==='GET'){
  const items=await query('/rest/v1/recommended_books?order=sort_order.desc,created_at.desc&limit=1000','GET',undefined,token);
  return send(res,200,{items:items.map(displayBook)});
 }
 if(req.method==='POST'||req.method==='PATCH'){
  const data=validate(req.body||{});let path='/rest/v1/recommended_books';
  if(req.method==='PATCH'){if(!uuid.test(req.body.id||''))return send(res,400,{error:'도서 ID 오류'});path+='?id=eq.'+req.body.id;}
  const rows=await query(path,req.method,data,token);if(!rows?.length)return send(res,404,{error:'도서를 찾을 수 없습니다.'});await notify(req,['/','/books','/books/'+rows[0].id]);return send(res,req.method==='POST'?201:200,{item:displayBook(rows[0])});
 }
 if(req.method==='DELETE'){if(!uuid.test(req.query.id||''))return send(res,400,{error:'도서 ID 오류'});await query('/rest/v1/recommended_books?id=eq.'+req.query.id,'DELETE',undefined,token);await notify(req,['/','/books','/books/'+req.query.id]);return send(res,200,{ok:true});}
 return send(res,405,{error:'허용되지 않은 요청입니다.'});
}catch(e){return send(res,e.status||500,{error:e.status&&e.status<500?e.message:'도서 정보를 처리하지 못했습니다.'});}};
module.exports.validate=validate;
