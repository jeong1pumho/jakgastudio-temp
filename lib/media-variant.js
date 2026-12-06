'use strict';
const {createHash}=require('node:crypto');

const widths=new Set(['320','640','960']);
const memory=new Map();
const pendingSources=new Map();
let bytes=0;

function version(source){
 return createHash('sha256').update(source).digest('hex').slice(0,24);
}

function url(path,source,width){
 return path+'?v='+version(source)+(width?'&w='+width:'');
}

function settings(req,res,source){
 const {v,w}=req.query||{};
 if(v!==version(source)||(w!==undefined&&!widths.has(w))){
  res.status(404).end();
  return;
 }
 return {width:w?Number(w):0,key:'media-1-'+v+(w?'-'+w:'')};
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
 if(!file){
  const input=variant.sourceKey?await source(variant.sourceKey,load):await load();
  if(!input)return res.status(404).end();
  file=variant.width?{
   type:'image/webp',
   body:await require('sharp')(input.body,{limitInputPixels:40_000_000}).autoOrient()
    .resize({width:variant.width,height:variant.width,fit:'inside',withoutEnlargement:true})
    .webp({quality:variant.width<=640?78:84}).toBuffer()
  }:input;
  remember(variant.key,file);
 }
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

module.exports={url,settings,serve,read};
