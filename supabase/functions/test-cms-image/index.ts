const origin='https://qrbavxempotptnmflqoq.supabase.co';
const prefix=`${origin}/storage/v1/object/authenticated/cms-media-private/`;

Deno.serve(async request=>{
 const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if(Deno.env.get('SUPABASE_URL')!==origin||!key)return new Response(null,{status:503});
 if(request.method!=='GET'&&request.method!=='HEAD')return new Response(null,{status:405});
 const params=new URL(request.url).searchParams;
 const kind=params.get('kind'),id=params.get('id')||'',slot=params.get('slot')||'';
 const match=slot.match(/^([1-9]\d?)(?:-(desktop|mobile|thumbnail))?$/);
 if(!match)return new Response(null,{status:404});
 const index=Number(match[1])-1,variant=match[2];
 let query:string;
 if(kind==='news'&&!variant&&index<20&&/^[a-z0-9-]{1,150}$/.test(id)){
  query=`news_posts?select=images&slug=eq.${id}&published_at=not.is.null&status=in.(ongoing,ended)&limit=1`;
 }else if(kind==='space'&&!variant&&index<80&&id==='gallery'){
  query='space_gallery?select=images&id=eq.1&limit=1';
 }else if(kind==='kv'&&variant&&index<10&&id==='home'){
  query='key_visual?select=slides&id=eq.1&limit=1';
 }else return new Response(null,{status:404});
 const headers={apikey:key,Authorization:`Bearer ${key}`};
 try{
  const data=await fetch(`${origin}/rest/v1/${query}`,{headers,redirect:'error',signal:AbortSignal.timeout(3000)});
  if(!data.ok)return new Response(null,{status:502});
  const [row]=await data.json();
  const src=kind==='news'?row?.images?.[index]:kind==='space'?row?.images?.[index]?.src:row?.slides?.[index]?.[variant];
  if(typeof src!=='string'||!src.startsWith(prefix+kind+'-')||
    !/^(news|space|kv)-[a-f0-9-]{36}\.(jpg|png|webp|avif)$/.test(src.slice(prefix.length)))return new Response(null,{status:404});
  const file=await fetch(src,{headers,method:request.method,redirect:'error',signal:AbortSignal.timeout(4000)});
  if(!file.ok)return new Response(null,{status:file.status===404?404:502});
  const mime=file.headers.get('Content-Type')?.split(';')[0]||'';
  if(!['image/jpeg','image/png','image/webp','image/avif'].includes(mime))return new Response(null,{status:502});
  return new Response(request.method==='HEAD'?null:file.body,{headers:{
   'Content-Type':mime,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
  }});
 }catch{return new Response(null,{status:502});}
});
