const {displayBrand}=require('../lib/seo');
'use strict';
const {nav}=require('../lib/home-content');
const {query,ready,esc,selected}=require('../lib/core');
const {renderContent}=require('../lib/rich');
const {origin,robots,plainDescription,isoDate,safeImage,jsonLd,faviconLinks}=require('../lib/seo');
const {news:publicPhotos,thumbnail:photoThumbnail}=require('../lib/cms-image');
const style="*{box-sizing:border-box}body{font-family:\"Apple SD Gothic Neo\",\"Malgun Gothic\",sans-serif;color:#3d3834;margin:0;background:#fff;line-height:1.7}a{color:inherit;text-decoration:none}button{font:inherit;cursor:pointer}\n.top{background:#302c29;color:#fff;padding:16px 0}.top-inner{max-width:1160px;margin:auto;padding:0 22px;display:flex;justify-content:space-between;align-items:center}.top a{font-size:13px}\n.wrap{max-width:1130px;padding:55px 24px 100px;margin:auto}.section-title{padding:10px 0 34px;border-bottom:1px solid #e4e0db;margin-bottom:36px}.eyebrow{font-size:13px;letter-spacing:.15em;color:#98785f}.eyebrow b{font-size:15px;margin-left:6px}\n.heading{display:flex;align-items:baseline;gap:15px;flex-wrap:wrap;margin:10px 0 0}.heading h2{font-size:32px;font-weight:600;margin:0;letter-spacing:-.05em}.heading span{color:#86786f;font-size:16px}\n.cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:44px 24px}.card{text-align:center}.card img,.image-blank{width:100%;aspect-ratio:4/3;object-fit:cover;display:block;background:#f5f1ec}.image-blank{display:flex;align-items:center;justify-content:center;color:#999}\n.card h2{font-size:19px;line-height:1.5;font-weight:500;margin:14px 0 7px;overflow-wrap:anywhere}\n.state{display:inline-block;font-size:12px;border-radius:20px;padding:4px 12px;background:#f2f2f1;color:#686561}.state.ongoing{background:#e9f0e9;color:#466c48}\n.post-title{font-weight:700;text-align:center;font-size:29px;line-height:1.4;letter-spacing:-.05em;margin:15px 0 40px}.post-state{text-align:center;margin:-20px 0 35px}\n.photos{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}.photo-button{border:0;padding:0;cursor:zoom-in;background:#f5f3f0;display:block;width:100%}.photo-button img{width:100%;aspect-ratio:1/1;object-fit:cover;display:block}\n.content{width:max-content;max-width:min(920px,100%);margin:54px auto;line-height:1.95;overflow-wrap:anywhere}.content .legacy-text{white-space:pre-wrap}.content h2{font-size:25px;font-weight:600;line-height:1.4}.content h3{font-size:20px;font-weight:600}.content p{margin:0}.content ul,.content ol{padding-left:28px}.content a{text-decoration:underline;color:#836047}.content div[style*=\"center\"],.content p[style*=\"center\"],.content h2[style*=\"center\"],.content h3[style*=\"center\"]{text-align:center}\n@font-face{font-family:'KakaoNews';src:url('/assets/fonts/KakaoRegular.ttf') format('truetype');font-weight:400;font-display:swap}\n@font-face{font-family:'KakaoNews';src:url('/assets/fonts/KakaoBold.ttf') format('truetype');font-weight:700;font-display:swap}\n.content{font-family:'Noto Sans KR',sans-serif}\n.content [data-font='noto-sans']{font-family:'Noto Sans KR','Noto Sans KR',sans-serif}\n.content [data-font='ibm-plex']{font-family:'IBM Plex Sans KR','Noto Sans KR',sans-serif}\n.content [data-font='gothic-a1']{font-family:'Gothic A1','Noto Sans KR',sans-serif}\n.content [data-font='nanum-gothic']{font-family:'Nanum Gothic','Noto Sans KR',sans-serif}\n.content [data-font='gowun-dodum']{font-family:'Gowun Dodum','Noto Sans KR',sans-serif}\n.content [data-font='black-han']{font-family:'Black Han Sans','Noto Sans KR',sans-serif}\n.content [data-font='do-hyeon']{font-family:'Do Hyeon','Noto Sans KR',sans-serif}\n.content [data-font='jua']{font-family:'Jua','Noto Sans KR',sans-serif}\n.content [data-font='sunflower']{font-family:'Sunflower','Noto Sans KR',sans-serif}\n.content [data-font='noto-serif']{font-family:'Noto Serif KR','Noto Sans KR',sans-serif}\n.content [data-font='nanum-myeongjo']{font-family:'Nanum Myeongjo','Noto Sans KR',sans-serif}\n.content [data-font='gowun-batang']{font-family:'Gowun Batang','Noto Sans KR',sans-serif}\n.content [data-font='hahmlet']{font-family:'Hahmlet','Noto Sans KR',sans-serif}\n.content [data-font='song-myung']{font-family:'Song Myung','Noto Sans KR',sans-serif}\n.content [data-font='gaegu']{font-family:'Gaegu','Noto Sans KR',sans-serif}\n.content [data-font='gamja-flower']{font-family:'Gamja Flower','Noto Sans KR',sans-serif}\n.content [data-font='single-day']{font-family:'Single Day','Noto Sans KR',sans-serif}\n.content [data-font='yeon-sung']{font-family:'Yeon Sung','Noto Sans KR',sans-serif}\n.content [data-font='nanum-pen']{font-family:'Nanum Pen Script','Noto Sans KR',sans-serif}\n.content [data-font='nanum-brush']{font-family:'Nanum Brush Script','Noto Sans KR',sans-serif}\n.content [data-font='poor-story']{font-family:'Poor Story','Noto Sans KR',sans-serif}\n.content [data-font='hi-melody']{font-family:'Hi Melody','Noto Sans KR',sans-serif}\n.content [data-font='cute-font']{font-family:'Cute Font','Noto Sans KR',sans-serif}\n.content [data-font='kakao']{font-family:'KakaoNews','Noto Sans KR',sans-serif}\n.content [data-font='default']{font-family:'Noto Sans KR',sans-serif}\n.content [data-font='malgun']{font-family:'Malgun Gothic','Noto Sans KR',sans-serif}\n.back{display:block;width:max-content;margin:65px auto 0;border:1px solid #c1b6ab;padding:12px 27px;font-size:14px}.back:hover{background:#f8f3ee}\n.viewer[hidden]{display:none!important}.viewer{position:fixed;inset:0;z-index:2000;background:rgba(11,10,9,.91);display:flex;justify-content:center;align-items:center;padding:65px 70px}.viewer img{width:auto;height:auto;max-width:100%;max-height:100%;object-fit:contain;user-select:none}\n.viewer button{position:absolute;border:0;border-radius:50%;width:44px;height:44px;background:rgba(255,255,255,.18);color:#fff;font-size:28px;line-height:1}.viewer button:hover{background:rgba(255,255,255,.35)}.viewer .close{top:15px;right:20px}.viewer .prev{left:12px;top:50%;transform:translateY(-50%)}.viewer .next{right:12px;top:50%;transform:translateY(-50%)}.viewer .count{position:absolute;bottom:20px;color:white;font-size:13px}body.viewer-open{overflow:hidden}\n@media(max-width:740px){.wrap{padding:38px 17px 70px}.heading h2{font-size:26px}.heading span{font-size:14px}.cards{grid-template-columns:repeat(2,minmax(0,1fr));gap:22px 12px}.card h2{font-size:15px}.photos{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.post-title{font-size:23px}.viewer{padding:65px 45px}.viewer button{height:36px;width:36px;font-size:22px}}";
const dateStyles="\n.card-date{margin:0 0 10px;font-size:14px;font-weight:400;line-height:1.5;color:#857f78;letter-spacing:0;overflow-wrap:anywhere}\n.card-date time{white-space:nowrap}\n.post-title.with-date{margin-bottom:11px}\n.post-date{display:flex;align-items:center;justify-content:center;gap:7px;flex-wrap:wrap;text-align:center;color:#817a73;font-size:15px;font-weight:400;line-height:1.65;margin:0 0 29px}\n.post-date time{white-space:nowrap}\n.post-date .date-icon{font-size:16px;color:#8b8277}\n.post-date .date-caption{margin-right:2px}\n.post-date + .post-state{margin:-11px 0 35px}\n@media(max-width:740px){.card-date{font-size:12px}.post-date{font-size:13px;gap:5px;margin-bottom:24px}.post-date + .post-state{margin:-7px 0 29px}}\n";
const eventLabels={reading:'독서',writing:'글쓰기',exhibition:'전시',themed:'주제모임',special:'특별행사'};
const operatorLabels={studio:'작가작업실 JEJU 운영',rental:'대관 행사',external:'외부 행사'};
const extraStyle=".event-tags{display:flex;justify-content:center;flex-wrap:wrap;gap:7px;margin:-18px auto 26px}.event-tag{display:inline-block;color:#615348;background:#f2ede8;padding:4px 11px;font-size:12px}.event-owner{text-align:center;font-size:14px;color:#716558;margin:0 0 26px}.rental-link{border:1px solid #d7c5b4;padding:28px;text-align:center;max-width:920px;margin:38px auto}.rental-link h3{font-size:20px;font-weight:500;margin:0 0 9px}.rental-link p{font-size:14px;color:#786a5e;margin:0 0 18px}.rental-link a{border:1px solid #9e8774;padding:10px 25px;display:inline-block}";
const lightboxJs="(()=>{const box=document.getElementById('viewer'),thumbs=[...document.querySelectorAll('[data-viewer]')],image=document.getElementById('viewerImage'),count=document.getElementById('count');let index=0,swipe=0;\nfunction display(i){index=(i+thumbs.length)%thumbs.length;const source=thumbs[index].querySelector('img');image.src=thumbs[index].dataset.full;image.alt=source.alt;count.textContent=(index+1)+' / '+thumbs.length;}\nfunction open(i){display(i);box.hidden=false;document.body.classList.add('viewer-open');document.getElementById('close').focus();}\nfunction close(){box.hidden=true;image.removeAttribute('src');document.body.classList.remove('viewer-open');thumbs[index].focus();}\nthumbs.forEach((t,i)=>t.addEventListener('click',()=>open(i)));\ndocument.getElementById('close').addEventListener('click',close);\ndocument.getElementById('prev').addEventListener('click',()=>display(index-1));\ndocument.getElementById('next').addEventListener('click',()=>display(index+1));\nbox.addEventListener('click',e=>{if(e.target===box)close();});\ndocument.addEventListener('keydown',e=>{if(box.hidden)return;if(e.key==='Escape')close();if(e.key==='ArrowLeft')display(index-1);if(e.key==='ArrowRight')display(index+1);});\nbox.addEventListener('touchstart',e=>{swipe=e.changedTouches[0].clientX},{passive:true});box.addEventListener('touchend',e=>{const diff=e.changedTouches[0].clientX-swipe;if(Math.abs(diff)>40)display(index+(diff<0?1:-1));},{passive:true});\n})();";
// NEWS-only display dates: no schedule/calendar side effects.
function displayDateMarkup(p){
 const start=String(p.event_date_start||''),end=String(p.event_date_end||'');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(start))return '';
 const weekday=d=>['일','월','화','수','목','금','토'][new Date(d+'T00:00:00Z').getUTCDay()];
 const time=d=>'<time datetime="'+esc(d)+'">'+esc(d.replace(/-/g,'.'))+' ('+weekday(d)+')</time>';
 return time(start)+(end&&/^\d{4}-\d{2}-\d{2}$/.test(end)?' <span aria-hidden="true">~</span> '+time(end):'');
}
function label(status){return status==='ongoing'?'진행중':'종료';}
function thumbnail(url,alt,first=false){return '<img src="'+esc(url)+'" alt="'+esc(alt)+'" loading="'+(first?'eager':'lazy')+'" decoding="async"'+(first?' fetchpriority="high"':'')+'>'; }
function card(p){
 const cover=Array.isArray(p.images)?(p.images[p.cover_index]||p.images[0]):'';
 const dates=displayDateMarkup(p);
 return '<a class="card" href="/news/'+encodeURIComponent(p.slug)+'">'+
 (cover?thumbnail(cover,displayBrand(p.title)):'<div class="image-blank">사진 없음</div>')+
 '<h2>'+esc(displayBrand(p.title))+'</h2>'+(dates?'<div class="card-date">'+dates+'</div>':'')+'<span class="state '+(p.status==='ongoing'?'ongoing':'ended')+'">'+label(p.status)+'</span></a>';
}
module.exports=async(req,res)=>{
 try{
  if(req.method!=='GET')return res.status(405).end();
  if(!ready())return res.status(503).send('DB not configured');
  const urlPath=(req.url||'').split('?')[0];
  const slug=(typeof req.query?.slug==='string'?req.query.slug:'')|| (urlPath.includes('/news/')?decodeURIComponent(urlPath.split('/news/')[1]||''):'');
  const listing=!slug||slug==='news';
  if(listing){res.setHeader('Cache-Control','no-store');return res.redirect(308,'/news');}
  if(!listing&&!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))return res.status(404).send('소식을 찾을 수 없습니다.');
  const q='/rest/v1/news_posts?select='+selected+(listing?'&status=eq.ended&order=sort_order.desc,published_at.desc.nullslast,created_at.desc':'&status=in.(ongoing,ended)&published_at=not.is.null&slug=eq.'+encodeURIComponent(slug)+'&limit=1');
  let rows;
  if(listing){
    rows=[];
    for(let offset=0;offset<100000;offset+=500){
      const batch=await query(q+'&limit=500&offset='+offset);
      rows.push(...batch);
      if(batch.length<500)break;
    }
  }else rows=await query(q);
  if(!listing&&!rows.length)return res.status(404).send('소식이 없습니다.');
  const previews=(rows[0]?.images||[]).map((src,i)=>photoThumbnail(src,'news',slug,i+1));
  rows=rows.map(publicPhotos);
  let body='',script='',sessions=[];
  if(rows[0]?.operator_type==='studio'){
    const links=await query('/rest/v1/calendar_event_news?select=schedule_events(id,event_date,start_time,end_time)&news_post_id=eq.'+encodeURIComponent(rows[0].id));
    sessions=links.map(link=>link.schedule_events).filter(Boolean).sort((a,b)=>(a.event_date+a.start_time).localeCompare(b.event_date+b.start_time));
  }
  if(listing){
    body='<div class="cards">'+rows.map(card).join('')+'</div>';
    if(!rows.length)body='<p style="text-align:center;margin:70px 0;color:#857a72">종료된 소식이 없습니다.</p>';
  } else {
    const p=rows[0],images=Array.isArray(p.images)?p.images.slice(0,20):[];
    const dates=displayDateMarkup(p);
    body='<h1 class="post-title'+(dates?' with-date':'')+'">'+esc(displayBrand(p.title))+'</h1>'+
      (dates?'<div class="post-date"><span class="date-icon" aria-hidden="true">▦</span><span class="date-caption">'+(p.event_date_end?'기간':'일정')+'</span>'+dates+'</div>':'')+
      '<div class="post-state"><span class="state '+(p.status==='ongoing'?'ongoing':'ended')+'">'+label(p.status)+'</span></div>'+
    '<div class="event-tags">'+[eventLabels[p.event_type],operatorLabels[p.operator_type]].filter(Boolean).map(x=>'<span class="event-tag">'+esc(x)+'</span>').join('')+'</div>'+
    (p.operator_type==='rental'&&p.external_organizer?'<p class="event-owner"><strong>주최</strong> '+esc(p.external_organizer)+' &nbsp;·&nbsp; <strong>장소</strong> 작가작업실 JEJU (제주 이호테우)</p>':
      p.operator_type==='studio'?'<p class="event-owner"><strong>운영</strong> 작가작업실 JEJU</p>':'');
    if(sessions.length)body+='<p class="event-owner">'+sessions.map(e=>esc(e.event_date+' '+e.start_time.slice(0,5)+'–'+e.end_time.slice(0,5))).join('<br>')+'</p>';
    if(p.price_krw!=null)body+='<p class="event-owner"><strong>1인 참가비</strong> '+(p.price_krw===0?'무료':p.price_krw.toLocaleString('ko-KR')+'원')+'</p>';
    body+='<div class="photos" id="photos">'+images.map((img,i)=>'<button type="button" class="photo-button" data-viewer="'+i+'" data-full="'+esc(img)+'" aria-label="'+(i+1)+'번째 사진 크게 보기">'+thumbnail(previews[i]||img,displayBrand(p.title)+' 사진 '+(i+1),i===0)+'</button>').join('')+'</div>';
    body+='<article class="content">'+displayBrand(renderContent(p.content))+'</article>';
    if(p.operator_type==='rental')body+='<aside class="rental-link"><h3>이런 모임을 준비하고 계신가요?</h3><p>제주 이호테우 작가작업실 JEJU의 공간대관 안내를 확인해 보세요.</p><a href="/programs/space-rental">공간 대관 안내 보기 ↗</a></aside>';
    if(images.length){
      body+='<div class="viewer" id="viewer" role="dialog" aria-modal="true" aria-label="사진 크게 보기" hidden><button class="close" id="close" type="button" aria-label="사진 닫기">×</button><button class="prev" id="prev" type="button" aria-label="이전 사진">‹</button><img id="viewerImage" alt=""><button class="next" id="next" type="button" aria-label="다음 사진">›</button><span class="count" id="count"></span></div>';
      script='<script>'+lightboxJs+'</script>';
    }
  }

  // NEWS date labels are optional; the existing content, status and SEO are preserved.
  const base=origin(req);
  const seoUrl=base+(listing?'/news':'/news/'+encodeURIComponent(slug));
  const entry=listing?null:rows[0];
  const entryTitle=displayBrand(entry?.title);
  const seoTitle=entry
    ?(entryTitle.includes('작가작업실')?entryTitle:entryTitle+' | 작가작업실 제주')
    :'소식 | 독서모임·글쓰기 클래스·북나이트 · 작가작업실 제주';
  const seoDescription=entry
    ?(plainDescription(displayBrand(renderContent(entry.content)),155)||'제주 이호테우 작가작업실 제주의 ' +entryTitle+' 관련 모임·행사 안내입니다.')
    :'제주 이호테우의 작가작업실 제주에서 전하는 책방, 독서모임, 글쓰기 클래스, 북나이트와 북토크 운영 소식.';
  const images=entry&&Array.isArray(entry.images)?entry.images:[];
  const coverSrc=images[entry?.cover_index]||images[0];
  const cover=coverSrc?.startsWith('/media/cms/')?base+coverSrc:safeImage(coverSrc);
  const seoImage=cover||base+'/assets/hero-01.jpg';
  const schema=entry
    ?{'@type':'BlogPosting','@id':seoUrl+'#article',
      headline:entryTitle,description:seoDescription,url:seoUrl,
      mainEntityOfPage:{'@type':'WebPage','@id':seoUrl},inLanguage:'ko-KR',
      author:{'@type':'Organization',name:'작가작업실 제주',url:base+'/'},
      publisher:{'@type':'Organization',name:'작가작업실 제주',url:base+'/'},
      ...(entry.event_type?{keywords:(eventLabels[entry.event_type]||'모임')+', 제주 모임'}:{}),
      ...(entry.operator_type?{about:{'@type':'Thing',name:operatorLabels[entry.operator_type]}}:{}),
      ...(isoDate(entry.published_at||entry.created_at)?{datePublished:isoDate(entry.published_at||entry.created_at)}:{}),
      ...(isoDate(entry.updated_at)?{dateModified:isoDate(entry.updated_at)}:{}),
      ...(cover?{image:cover}:{})}
    :{'@type':'CollectionPage','@id':seoUrl+'#webpage',
      name:seoTitle,description:seoDescription,url:seoUrl,inLanguage:'ko-KR',
      mainEntity:{'@type':'ItemList',itemListElement:rows.slice(0,100).map((p,i)=>({
        '@type':'ListItem',position:i+1,name:displayBrand(p.title),url:base+'/news/'+encodeURIComponent(p.slug)
      }))}};
  const seoHead='<title>'+esc(seoTitle)+'</title>'+
    faviconLinks()+
    '<meta name="description" content="'+esc(seoDescription)+'">'+
    '<link rel="canonical" href="'+esc(seoUrl)+'">'+
    '<meta property="og:locale" content="ko_KR">'+
    '<meta property="og:type" content="'+(entry?'article':'website')+'">'+
    '<meta property="og:title" content="'+esc(seoTitle)+'">'+
    '<meta property="og:description" content="'+esc(seoDescription)+'">'+
    '<meta property="og:url" content="'+esc(seoUrl)+'">'+
    '<meta property="og:image" content="'+esc(seoImage)+'">'+
    '<meta name="twitter:card" content="summary_large_image">'+
    '<meta name="twitter:title" content="'+esc(seoTitle)+'">'+
    '<meta name="twitter:description" content="'+esc(seoDescription)+'">'+
    '<meta name="twitter:image" content="'+esc(seoImage)+'">'+
    '<script type="application/ld+json">'+jsonLd({'@context':'https://schema.org','@graph':[schema,...require('../lib/news-event').eventGraph(entry,sessions,seoUrl,seoDescription,cover),require('../lib/search-info').breadcrumb(base,[['모임·행사','/news'],[entryTitle,'/news/'+encodeURIComponent(slug)]])]})+'</script>';

  res.setHeader('Content-Type','text/html; charset=utf-8');
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Robots-Tag',robots(req));
  res.end('<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="'+robots(req)+'">'+seoHead+'<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR&amp;family=IBM+Plex+Sans+KR&amp;family=Gothic+A1&amp;family=Nanum+Gothic&amp;family=Gowun+Dodum&amp;family=Black+Han+Sans&amp;family=Do+Hyeon&amp;family=Jua&amp;family=Sunflower&amp;family=Noto+Serif+KR&amp;family=Nanum+Myeongjo&amp;family=Gowun+Batang&amp;family=Hahmlet&amp;family=Song+Myung&amp;family=Gaegu&amp;family=Gamja+Flower&amp;family=Single+Day&amp;family=Yeon+Sung&amp;family=Nanum+Pen+Script&amp;family=Nanum+Brush+Script&amp;family=Poor+Story&amp;family=Hi+Melody&amp;family=Cute+Font&amp;display=swap"><style>'+style+dateStyles+extraStyle+'</style><link rel="stylesheet" href="/assets/home-approved.css"><style>body{background:#fff;color:#3d3834}.kv-sticky-header{padding:0;font-family:HomeKakao,sans-serif;font-size:15px;line-height:1.86;letter-spacing:-.025em;-webkit-font-smoothing:antialiased}.kv-sticky-inner{margin:auto}</style></head><body><header class="kv-sticky-header"><div class="kv-sticky-inner">'+nav('/news')+'</div></header><main class="wrap"><div class="section-title"><p class="eyebrow">02 <b>MEETINGS &amp; EVENTS</b></p><div class="heading"><h2>모임·행사</h2></div></div>'+body+'<a class="back" data-page-return href="/news">이전 페이지로 돌아가기</a></main>'+script+'<script defer src="/assets/home-menu.js"></script><script defer src="/assets/page-return.js"></script><script defer src="/assets/site-analytics.js?v=owner-exclude-20261121"></script><script defer src="/assets/site-visitor.js?v=channel-v2"></script></body></html>');
 }catch(e){res.status(e.status||500).send('모임·행사를 불러오지 못했습니다.');}
};
