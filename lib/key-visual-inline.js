'use strict';
const {readFile}=require('node:fs/promises');
const path=require('node:path');
const {key}=require('./core');
const cms=require('./cms-image');
const optimized=require('./key-visual-optimized.json');
const {read}=require('./media-variant');

async function create(source,mode,token){
 const asset=optimized[source]?.[mode]||source;
 let input;
 if(asset.startsWith('/assets/')){
  input=await readFile(path.join(__dirname,'..',asset));
 }else{
  const headers=cms.managed(source,'kv')?{apikey:key(),Authorization:'Bearer '+token}:{};
  const response=await fetch(source,{headers,redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw Error('사진 미리보기를 만들 수 없습니다.');
  input=await read(response.body,50*1024*1024);
 }
 const image=require('sharp')(input,{limitInputPixels:40_000_000}).autoOrient()
  .resize({width:144,height:144,fit:'inside',withoutEnlargement:true});
 for(const quality of [52,40,30]){
  const encoded=(await image.clone().webp({quality}).toBuffer()).toString('base64');
  if(encoded.length<=8192)return encoded;
 }
 throw Error('사진 미리보기 용량을 줄일 수 없습니다.');
}
async function generate(slide,token){
 const [desktop,mobile]=await Promise.all([
  create(slide.desktop,'desktop',token),
  create(slide.mobile,'mobile',token)
 ]);
 return {desktop,mobile};
}
module.exports={generate};
