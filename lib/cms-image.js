const {root}=require('./core');
const {Readable}=require('node:stream');
const {pipeline}=require('node:stream/promises');
const TEST='https://qrbavxempotptnmflqoq.supabase.co';
const prefix=TEST+'/storage/v1/object/authenticated/cms-media-private/';
const managed=(value,kind)=>root()===TEST&&typeof value==='string'&&value.startsWith(prefix)&&
 /^((news|space|kv)-[a-f0-9-]{36}\.(jpg|png|webp|avif))$/.test(value.slice(prefix.length))&&
 value.slice(prefix.length).startsWith(kind+'-');

function image(value,kind,id,slot){
 return managed(value,kind)?`/media/cms/${kind}/${encodeURIComponent(id)}/${slot}`:value;
}
const news=post=>({...post,images:(post.images||[]).map((src,i)=>image(src,'news',post.slug,i+1))});
const space=items=>items.map((item,i)=>({...item,src:image(item.src,'space','gallery',i+1)}));
const slides=items=>items.map((item,i)=>{
 const next={...item};
 for(const variant of ['desktop','mobile','thumbnail'])next[variant]=image(item[variant],'kv','home',`${i+1}-${variant}`);
 return next;
});

async function serve(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET'&&req.method!=='HEAD')return res.status(405).end();
 const {kind,id,slot}=req.query||{};
 if(root()!==TEST||!['news','space','kv'].includes(kind)||typeof id!=='string'||typeof slot!=='string'||
  !/^[a-z0-9-]{1,150}$/.test(id)||!/^\d{1,2}(?:-(desktop|mobile|thumbnail))?$/.test(slot))return res.status(404).end();
 try{
  const params=new URLSearchParams({kind,id,slot});
  const upstream=await fetch(`${TEST}/functions/v1/test-cms-image?${params}`,{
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
module.exports={managed,news,space,slides,serve};
