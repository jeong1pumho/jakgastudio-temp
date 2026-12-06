const {root,query}=require('./core');
const variant=require('./media-variant');

const bookIdPattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const imagePath=(id,index=0,source,width)=>{
 const path=`/media/books/${id}/${index+1}`;
 return typeof source==='string'&&source?variant.url(path,source,width):path;
};
const publicImages=book=>Array.isArray(book.images)?book.images.map((_,index)=>imagePath(book.id,index)):[];
async function sourceFor(id,slot){
 const [book]=await query('/rest/v1/recommended_books?select=images,updated_at&published=eq.true&id=eq.'+id);
 return {src:book?.images?.[Number(slot)-1],revision:book?.updated_at};
}

async function serve(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET'&&req.method!=='HEAD'){
  res.setHeader('Allow','GET, HEAD');
  return res.status(405).end();
 }
 const {id,slot}=req.query;
 if(typeof id!=='string'||!bookIdPattern.test(id)||typeof slot!=='string'||!/^([1-9]|1[0-9]|20)$/.test(slot))return res.status(404).end();
 try{
  const {src,revision}=await sourceFor(id,slot);
  const prefix=root()+'/storage/v1/object/public/book-media/books/';
  const managed=root()+'/storage/v1/object/authenticated/book-originals/';
  if(typeof src!=='string')return res.status(404).end();
  const privateImage=root()==='https://qrbavxempotptnmflqoq.supabase.co'&&src.startsWith(managed)&&/^[a-f0-9-]{36}\.jpg$/i.test(src.slice(managed.length));
  if(!privateImage&&(!src.startsWith(prefix)||!/^[a-f0-9-]{36}\.(jpg|png|webp)$/i.test(src.slice(prefix.length))))return res.status(404).end();
  const target=privateImage?`${root()}/functions/v1/test-book-image?id=${id}&slot=${slot}`:src;
  if(req.query.v!==undefined||req.query.w!==undefined){
   if(req.query.w==='320')return res.status(404).end();
   const settings=variant.settings(req,res,src);
   if(!settings)return;
   if(settings.width){
    settings.protectedCard=true;
    settings.sourceKey='book-source-'+variant.url('',src);
    settings.confirm=async()=>{const current=await sourceFor(id,slot);return current.src===src&&current.revision===revision;};
   }
   return await variant.serve(req,res,settings,async()=>{
    const upstream=await fetch(target,{redirect:'error',signal:AbortSignal.timeout(8000)});
    if(upstream.status===404)return;
    const type=upstream.headers.get('content-type')?.split(';')[0];
    if(!upstream.ok||!['image/jpeg','image/png','image/webp'].includes(type))throw Error('Invalid upstream book image');
    const body=await variant.read(upstream.body);
    if(privateImage){
     const current=await sourceFor(id,slot);
     if(current.src!==src||current.revision!==revision)return;
    }
    return {type,body};
   });
  }
  const upstream=await fetch(target,{method:req.method,redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!upstream.ok)return res.status(upstream.status===404?404:502).end();
  const mime=upstream.headers.get('content-type')?.split(';')[0];
  if(!['image/jpeg','image/png','image/webp'].includes(mime))return res.status(502).end();
  res.setHeader('Content-Type',mime);
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Cache-Control','public, max-age=0, must-revalidate');
  if(req.method==='HEAD')return res.status(200).end();
  return res.status(200).send(Buffer.from(await upstream.arrayBuffer()));
 }catch{
  return res.status(502).end();
 }
}

module.exports={imagePath,publicImages,serve};
