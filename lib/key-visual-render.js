const {displayBrand}=require('./seo');
'use strict';
const {esc}=require('./core');
const optimized=require('./key-visual-optimized.json');
const initial=require('./key-visual-initial.json');
const mobileMedia='(max-width:700px) and (orientation:portrait)';
const desktopMedia='(min-width:701px), (orientation:landscape)';
const inline=value=>typeof value==='string'&&value.length<=8192&&/^UklGR[A-Za-z0-9+/]*={0,2}$/.test(value)?value:'';
function render(html,rows){
 const published=rows?.[0]?.slides;
 const slides=Array.isArray(published)&&published.length>=1&&published.length<=10?published:initial;
 const cms=require('./cms-image');
 const items=cms.slides(slides).map((item,i)=>({
  desktop:optimized[item.desktop]?.desktop||item.desktop,mobile:optimized[item.mobile]?.mobile||item.mobile,alt:item.alt||'',
  previewDesktop:cms.keyVisualPreview(slides[i].desktop,`${i+1}-desktop`),
  previewMobile:cms.keyVisualPreview(slides[i].mobile,`${i+1}-mobile`)
 }));
 const slide=(item,i,clone=false)=>{
  const first=i===0&&!clone;
  const desktop=first?inline(slides[i].inlinePreview?.desktop):'';
  const mobile=first?inline(slides[i].inlinePreview?.mobile):'';
  const inlineStyle=[desktop&&`--kv-inline-desktop:url(data:image/webp;base64,${desktop})`,mobile&&`--kv-inline-mobile:url(data:image/webp;base64,${mobile})`].filter(Boolean).join(';');
  return `<div class="kv-slide${inlineStyle?' kv-inline-first':''}"${inlineStyle?` style="${inlineStyle}"`:''} role="group" aria-roledescription="슬라이드" aria-label="${i+1} / ${items.length}" data-preview-desktop="${esc(item.previewDesktop)}" data-preview-mobile="${esc(item.previewMobile)}"${clone?' aria-hidden="true"':''}><picture class="kv-mobile-picture"><source media="${mobileMedia}" ${first?'srcset':'data-srcset'}="${esc(item.mobile)}"><img ${first?'src':'data-src'}="${esc(item.desktop)}" alt="${clone?'':esc(displayBrand(item.alt))}" draggable="false" decoding="async"${first?' loading="eager" fetchpriority="high"':''}></picture></div>`;
 };
 const viewport=`<div class="kv-carousel-viewport" id="kv-carousel" role="region" aria-roledescription="캐러셀" aria-label="작가작업실 제주의 ${items.length}장 사진"><div class="kv-carousel-track" id="kv-carousel-track">${slide(items.at(-1),items.length-1,true)}${items.map((item,i)=>slide(item,i)).join('')}${slide(items[0],0,true)}</div></div>\n  `;
 const start=html.indexOf('<div class="kv-carousel-viewport" id="kv-carousel"'),end=html.indexOf('<div class="kv-carousel-scrim"',start);
 if(start<0||end<0)throw Error('Key visual template markers missing');
 html=html.slice(0,start)+viewport+html.slice(end);
 html=html.replace(/(<div class="kv-carousel-dots"[^>]*>)[\s\S]*?(<\/div>)/,(_,open,close)=>open+items.map((_,i)=>`<button type="button" class="kv-dot" data-slide="${i+1}" aria-label="${i+1}번 사진 보기" aria-current="${i===0}"></button>`).join('')+close);
 html=html.replace(/(<span class="sr-only" id="kv-carousel-status"[^>]*>)[^<]*/,`$1사진 1 / ${items.length}`);
 const preload=`<link rel="preload" as="image" href="${esc(items[0].desktop)}" media="${desktopMedia}" fetchpriority="high"><link rel="preload" as="image" href="${esc(items[0].mobile)}" media="${mobileMedia}" fetchpriority="high">`;
 return html.replace(/<meta\b[^>]*\bname="viewport"[^>]*>/i,tag=>tag+preload);
}
module.exports={render};
