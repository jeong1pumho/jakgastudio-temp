'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const sharp=require('sharp');
const map=require('../lib/key-visual-optimized.json');
const root=path.resolve(__dirname,'..');
async function run(){
 const jobs=new Map();
 for(const variants of Object.values(map)){
  for(const [mode,asset] of Object.entries(variants)){
   if(!/^\/assets\/kv-fast-[a-f0-9]+-(desktop|mobile)\.webp$/.test(asset))throw Error('Invalid KV asset: '+asset);
   jobs.set(asset,mode);
  }
 }
 for(const [asset,mode] of jobs){
  const src=path.join(root,asset),dest=src.replace(/\.webp$/,'-cold-v1.webp');
  const desktop=mode==='desktop',width=desktop?1920:1080,height=desktop?1080:1920,budget=(desktop?300:180)*1024;
  const image=sharp(src,{limitInputPixels:40000000}).resize({width,height,fit:'inside',withoutEnlargement:true});
  let body;
  for(const quality of [84,80,76,72,68]){
   body=await image.clone().webp({quality,effort:5}).toBuffer();
   if(body.length<=budget)break;
  }
  await fs.writeFile(dest,body);
  console.log('KV cold asset',path.basename(dest),body.length+' bytes');
 }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
