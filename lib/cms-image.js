const {root,query}=require('./core');
const {Readable}=require('node:stream');
const {pipeline}=require('node:stream/promises');
const {createReadStream}=require('node:fs');
const path=require('node:path');
const variant=require('./media-variant');
const TEST='https://qrbavxempotptnmflqoq.supabase.co';
const prefix=TEST+'/storage/v1/object/authenticated/cms-media-private/';
const managed=(value,kind)=>root()===TEST&&typeof value==='string'&&value.startsWith(prefix)&&
 /^((news|space|kv)-[a-f0-9-]{36}\.(jpg|png|webp|avif))$/.test(value.slice(prefix.length))&&
 value.slice(prefix.length).startsWith(kind+'-');

function image(value,kind,id,slot){
 return managed(value,kind)?variant.url(route(kind,id,slot),value):value;
}
const route=(kind,id,slot)=>`/media/cms/${kind}/${encodeURIComponent(id)}/${slot}`;
const staticPath=slot=>`/assets/space-refresh-20261104-${String(slot).padStart(2,'0')}.webp`;
function staticThumb(src){
 const match=/^\/assets\/space-refresh-20261104-(0[1-9]|1\d|2[0-2])\.webp$/.exec(src);
 return match?variant.url(route('static','space',Number(match[1])),src,640):src;
}
function publicStorage(src,kind){
 if(typeof src!=='string')return false;
 const match=/^https:\/\/([a-z]+)\.supabase\.co\/storage\/v1\/object\/public\/(news-media|space-media)\/([a-zA-Z0-9_/-]+\.(?:jpe?g|png|webp|avif))$/.exec(src);
 return Boolean(match&&['qrbavxempotptnmflqoq','dolgltddpnxzwlqigtjw'].includes(match[1])&&match[2]===kind+'-media');
}
function thumbnail(src,kind,id,slot){
 if(managed(src,kind)||publicStorage(src,kind))return variant.url(route(kind,id,slot),src,640);
 return kind==='space'?staticThumb(src):src;
}
function spaceHeroSrcset(thumbnail){
 const match=/^(\/media\/cms\/(?:static\/space\/(?:[1-9]|1\d|2[0-2])|space\/gallery\/1)\?v=[a-f0-9]{24})&w=640$/.exec(thumbnail);
 if(!match)return '';
 return variant.spaceHeroWidths.map(width=>`${match[1]}&w=${width} ${width}w`).join(', ');
}
function newsCover(post){
 const images=post.images||[];
 const index=images[post.cover_index]?Number(post.cover_index):0;
 return thumbnail(images[index],'news',post.slug,index+1);
}
function publicKeyVisual(src){
 return typeof src==='string'&&/^https:\/\/(?:qrbavxempotptnmflqoq|dolgltddpnxzwlqigtjw)\.supabase\.co\/storage\/v1\/object\/public\/key-visual\/[a-f0-9-]{36}\.(?:webp|png)$/.test(src);
}
function keyVisualPreview(src,slot){
 return managed(src,'kv')||publicKeyVisual(src)?variant.url(route('kv','home',slot),src,320):'';
}
const news=post=>({...post,images:(post.images||[]).map((src,i)=>image(src,'news',post.slug,i+1))});
const space=items=>items.map((item,i)=>({...item,src:image(item.src,'space','gallery',i+1),
 thumbnail:thumbnail(item.src,'space','gallery',i+1)}));
const slides=items=>items.map((item,i)=>{
 const next={...item};
 for(const variant of ['desktop','mobile','thumbnail'])next[variant]=image(item[variant],'kv','home',`${i+1}-${variant}`);
 return next;
});

async function sourceFor(kind,id,slot){
 const [number,format]=slot.split('-');
 const index=Number(number)-1;
 if(index<0)return;
 if(kind==='news'&&!format&&index<20){
  const [row]=await query(`/rest/v1/news_posts?select=images,updated_at&slug=eq.${id}&published_at=not.is.null&status=in.(ongoing,ended)&limit=1`);
  return {src:row?.images?.[index],revision:row?.updated_at};
 }
 if(kind==='space'&&id==='gallery'&&!format&&index<80){
  const [row]=await query('/rest/v1/space_gallery?select=images,version&id=eq.1&limit=1');
  return {src:row?.images?.[index]?.src,revision:row?.version};
 }
 if(kind==='kv'&&id==='home'&&format&&index<10){
  const [row]=await query('/rest/v1/key_visual?select=slides,revision&id=eq.1&limit=1');
  return {src:row?.slides?.[index]?.[format],revision:row?.revision};
 }
}

async function serve(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET'&&req.method!=='HEAD')return res.status(405).end();
 const {kind,id,slot}=req.query||{};
 if(root()!==TEST||!['news','space','kv','static'].includes(kind)||typeof id!=='string'||typeof slot!=='string'||
  !/^[a-z0-9-]{1,150}$/.test(id)||!/^\d{1,2}(?:-(desktop|mobile|thumbnail))?$/.test(slot))return res.status(404).end();
 try{
  if(kind==='static'){
   if(id!=='space'||!/^(?:[1-9]|1\d|2[0-2])$/.test(slot)||!(req.query.w==='640'||variant.spaceHeroWidths.some(width=>String(width)===req.query.w)))return res.status(404).end();
   const src=staticPath(slot);
   const settings=variant.settings(req,res,src,true);
   if(!settings)return;
   return await variant.serve(req,res,settings,async()=>({
    type:'image/webp',body:await variant.read(createReadStream(path.join(__dirname,'..',src)))
   }));
  }
  const params=new URLSearchParams({kind,id,slot});
  const privateTarget=`${TEST}/functions/v1/test-cms-image?${params}`;
  if(req.query.v!==undefined||req.query.w!==undefined){
   const {src,revision}=await sourceFor(kind,id,slot)||{};
   const isPrivate=managed(src,kind);
   if(req.query.w==='320'&&kind!=='kv')return res.status(404).end();
   if(req.query.w==='480'&&kind!=='news')return res.status(404).end();
   const publicVariant=kind==='kv'?req.query.w==='320'&&publicKeyVisual(src):req.query.w&&publicStorage(src,kind);
   if(!isPrivate&&!publicVariant)return res.status(404).end();
   const settings=variant.settings(req,res,src,kind==='space'&&id==='gallery'&&slot==='1');
   if(!settings)return;
   if(kind==='news'&&settings.width){
    settings.protectedCard=true;
    settings.sourceKey='news-source-'+variant.url('',src);
    settings.confirm=async()=>{const current=await sourceFor(kind,id,slot);return current?.src===src&&current.revision===revision;};
   }
   if(kind==='kv'){
    settings.briefCache=true;
    settings.sourceKey='kv-source-'+variant.url('',src);
   }
   return await variant.serve(req,res,settings,async()=>{
    const upstream=await fetch(isPrivate?privateTarget:src,{redirect:'error',signal:AbortSignal.timeout(8000)});
    if(upstream.status===404)return;
    const type=upstream.headers.get('Content-Type')?.split(';')[0];
    if(!upstream.ok||!['image/jpeg','image/png','image/webp','image/avif'].includes(type))throw Error('Invalid upstream image');
    const body=await variant.read(upstream.body);
    // The existing private function resolves the slot itself. Check for an edit during that read.
    if(isPrivate){
     const current=await sourceFor(kind,id,slot);
     if(current?.src!==src||current.revision!==revision)return;
    }
    return {type,body};
   });
  }
  const upstream=await fetch(privateTarget,{
   method:req.method,redirect:'error',signal:AbortSignal.timeout(8000),
  });
  if(!upstream.ok)return res.status(upstream.status===404?404:502).end();
  const type=upstream.headers.get('Content-Type')?.split(';')[0];
  if(!['image/jpeg','image/png','image/webp','image/avif'].includes(type))return res.status(502).end();
  res.setHeader('Content-Type',type);
  res.setHeader('X-Content-Type-Options','nosniff');
  if(req.method==='HEAD')return res.status(200).end();
  res.status(200);
  await pipeline(Readable.fromWeb(upstream.body),res);
 }catch{if(!res.headersSent&&!res.destroyed)return res.status(502).end();}
}
module.exports={managed,news,newsCover,thumbnail,space,spaceHeroSrcset,staticThumb,slides,keyVisualPreview,serve};
