'use strict';
const {createHash}=require('node:crypto');

const widths=new Set(['320','480','640','960']);
const spaceHeroWidths=Object.freeze([768,1280,1920]);
const memory=new Map();
const pendingSources=new Map();
const pendingVariants=new Map();
let bytes=0;

function version(source){
 return createHash('sha256').update(source).digest('hex').slice(0,24);
}

function url(path,source,width){
 return path+'?v='+version(source)+(width?'&w='+width:'');
}

function settings(req,res,source,allowSpaceHero=false){
 const {v,w}=req.query||{};
 const spaceHero=allowSpaceHero&&typeof w==='string'&&spaceHeroWidths.some(width=>String(width)===w);
 if(typeof source!=='string'||v!==version(source)||(w!==undefined&&!widths.has(w)&&!spaceHero)){
  res.status(404).end();
  return;
 }
 return {width:w?Number(w):0,spaceHero,key:'media-1-'+v+(w?'-'+w:'')};
}

async function read(body,maxBytes=32*1024*1024){
 const chunks=[];
 let length=0;
 for await(const chunk of body){
  length+=chunk.length;
  if(length>maxBytes)throw Error('Image exceeds delivery limit');
  chunks.push(chunk);
 }
 return Buffer.concat(chunks,length);
}

function cardAttributes(url,sizes){
 if(typeof url!=='string'||!/^\/media\/(?:books|cms\/news)\/[a-z0-9-]+\/\d+\?v=[a-f0-9]{24}&w=640$/i.test(url))return '';
 const small=url.replace(/&w=640$/,'&w=480');
 const esc=require('./core').esc;
 return ' srcset="'+esc(small+' 480w, '+url+' 640w')+'" sizes="'+esc(sizes)+'"';
}

function remember(key,file){
 const size=file.body.length;
 if(size>2*1024*1024||memory.has(key))return;
 while(bytes+size>16*1024*1024||memory.size>=96){
  const oldest=memory.keys().next().value;
  bytes-=memory.get(oldest).body.length;
  memory.delete(oldest);
 }
 memory.set(key,file);
 bytes+=size;
}

async function serve(req,res,variant,load){
 const etag='"'+variant.key+'"';
 const cacheControl=variant.briefCache&&variant.width?'private, max-age=15, must-revalidate':'private, max-age=0, must-revalidate';
 // Share only successful, version-validated published KV full-image responses.
 // Keep the existing 15-second maximum public-removal grace at the CDN.
 const edgeKV=variant.briefCache&&!variant.width&&!req.headers?.authorization&&!req.headers?.cookie;
 if(req.headers?.['if-none-match']?.split(',').some(tag=>tag.trim().replace(/^W\//,'')===etag)){
  res.setHeader('Cache-Control',cacheControl);
  res.setHeader('ETag',etag);
  return res.status(304).end();
 }
 let file=memory.get(variant.key);
 let resultCache=file?'HIT':'MISS';
 if(!file){
  const create=async()=>{
   const input=variant.sourceKey?await source(variant.sourceKey,load):await load();
   if(!input)return;
   const output=variant.width?{
    type:'image/webp',
    body:await require('sharp')(input.body,{limitInputPixels:40_000_000}).autoOrient()
     .resize(variant.spaceHero
      ?{width:variant.width,withoutEnlargement:true}
      :{width:variant.width,height:variant.width,fit:'inside',withoutEnlargement:true})
     .webp({quality:variant.width<=640?78:84}).toBuffer()
   }:input;
   return output;
  };
  if(variant.protectedCard){
   if(pendingVariants.has(variant.key))resultCache='COALESCED';
   else pendingVariants.set(variant.key,create().finally(()=>pendingVariants.delete(variant.key)));
   file=await pendingVariants.get(variant.key);
   // Every caller must still own a current public reference after a shared read/encode.
   if(!file||!(await variant.confirm()))return res.status(404).end();
  }else file=await create();
  if(!file)return res.status(404).end();
  remember(variant.key,file);
 }
 if(variant.protectedCard)res.setHeader('X-Image-Variant-Cache',resultCache);
 res.setHeader('Cache-Control',cacheControl);
 if(edgeKV&&req.method==='GET')res.setHeader('Vercel-CDN-Cache-Control','public, s-maxage=15');
 res.setHeader('ETag',etag);
 res.setHeader('Content-Type',file.type);
 res.setHeader('Content-Length',file.body.length);
 res.setHeader('X-Content-Type-Options','nosniff');
 res.status(200);
 return req.method==='HEAD'?res.end():res.end(file.body);
}

async function source(key,load){
 const cached=memory.get(key);
 if(cached)return cached;
 if(!pendingSources.has(key)){
  pendingSources.set(key,Promise.resolve().then(load).then(file=>{
   if(file)remember(key,file);
   return file;
  }).finally(()=>pendingSources.delete(key)));
 }
 return pendingSources.get(key);
}

module.exports={url,settings,serve,read,cardAttributes,spaceHeroWidths};
