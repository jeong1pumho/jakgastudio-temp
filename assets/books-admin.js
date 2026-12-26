(()=>{'use strict';const $=id=>document.getElementById(id);let token=window.JAKAdminSession.read(),config,items=[],id=null,images=[],cropImage=null,busy=false,photoEdits={};
const message=s=>$('message').textContent=s;
const recommendationEditor=$('recommendation');
const richEditor=window.initRichEditor(recommendationEditor,message);
const richMarker='<!--book-rich-->';
let originalRecommendation='', initialMarkup='';
function openRecommendation(value){
 const formatted=value.startsWith(richMarker);
 richEditor.setContent(formatted?value.slice(richMarker.length):value,formatted);
 originalRecommendation=value;
 initialMarkup=recommendationEditor.innerHTML;
}
function recommendationPayload(){
 const markup=recommendationEditor.innerHTML;
 if(markup===initialMarkup)return {recommendation:originalRecommendation};
 return {recommendation:richEditor.getHtml(),recommendation_format:'html'};
}
async function api(url,method='GET',body){const r=await fetch(url,{method,headers:{'Content-Type':'application/json',...(token&&body?.action!=='login'?{Authorization:'Bearer '+await window.JAKAdminSession.token()}:{})},body:body?JSON.stringify(body):undefined});const data=await r.json();if(!r.ok){if(r.status===401){window.JAKAdminSession.clear();token=null;$('workspace').hidden=true;$('login').hidden=false;}throw Error(data.error||'요청에 실패했습니다.');}return data;}
const privatePhoto=src=>typeof src==='string'&&src.startsWith('https://qrbavxempotptnmflqoq.supabase.co/storage/v1/object/authenticated/book-originals/');
async function readPhoto(src){
 if(!privatePhoto(src))return fetch(src);
 if(!config)config=await api('/api/admin?action=config');
 return fetch(src,{headers:{apikey:config.key,Authorization:'Bearer '+await window.JAKAdminSession.token()},cache:'no-store'});
}
function showPhoto(img,src){
 if(!privatePhoto(src)){img.src=src;return;}
 readPhoto(src).then(response=>{
  if(!response.ok)throw Error('사진 미리보기를 불러오지 못했습니다.');
  return response.blob();
 }).then(blob=>{
  const url=URL.createObjectURL(blob);
  img.onload=img.onerror=()=>URL.revokeObjectURL(url);
  img.src=url;
 }).catch(error=>{img.alt=error.message;});
}
const views=window.createPostViews('books',$('pvSort'),$('pvNote'));
async function load(){const data=await api('/api/books?admin=1');items=data.items;$('list').replaceChildren();
const head=$('pvHead');
head.replaceChildren(head.firstElementChild);
views.header(head,'div');
const manage=document.createElement('span');
manage.textContent='관리';
head.append(manage);
for(const item of items){const row=document.createElement('div');row.className='list-row';const image=document.createElement('img');showPhoto(image,item.images[0]);image.alt=item.title;const info=document.createElement('div');info.className='info';const title=document.createElement('strong');title.textContent=item.title;const state=document.createElement('p');state.textContent=(item.published?'공개':'비공개')+' · 노출 순서 '+item.sort_order+' · 사진 '+item.images.length+'장';info.append(title,state);const edit=document.createElement('button');edit.textContent='수정';edit.onclick=()=>open(item);const del=document.createElement('button');del.textContent='삭제';del.onclick=async()=>{if(!confirm('이 추천 도서를 삭제하시겠습니까?'))return;del.disabled=true;try{await api('/api/books?id='+item.id,'DELETE');if(id===item.id)$('editor').hidden=true;await load();message('삭제했습니다.');}catch(e){message(e.message);del.disabled=false;}};row.append(image,info);views.row(row,item.id,'div');row.append(edit,del);$('list').append(row);}views.refresh();if(!items.length)$('list').textContent='아직 등록된 추천 도서가 없습니다.';$('login').hidden=true;$('workspace').hidden=false;}
function renderPhotos(){$('photos').replaceChildren();images.forEach((src,i)=>{const card=document.createElement('div'),img=document.createElement('img'),controls=document.createElement('div');showPhoto(img,src);img.alt='등록 사진 '+(i+1);controls.className='actions';for(const [label,action,disabled] of [['←',()=>{[images[i-1],images[i]]=[images[i],images[i-1]];renderPhotos();},i===0],['→',()=>{[images[i+1],images[i]]=[images[i],images[i+1]];renderPhotos();},i===images.length-1],['크롭 수정',()=>editCrop(i),false],['제거',()=>{images.splice(i,1);renderPhotos();},false]]){const b=document.createElement('button');b.type='button';b.textContent=label;b.setAttribute('aria-label',(i+1)+'번 사진 '+(label==='←'?'앞으로':label==='→'?'뒤로':label));b.disabled=disabled;b.onclick=action;controls.append(b);}card.append(img,controls);$('photos').append(card);});}
function open(item){id=item?.id||null;images=[...(item?.images||[])];photoEdits=structuredClone(item?.photo_edits||{});$('title').value=item?.title||'';const labelInput=$('recommendation-label-input');labelInput.value=item?.recommendation_label?.trim()?item.recommendation_label:labelInput.defaultValue;openRecommendation(item?.recommendation||'');$('sort-order').value=item?.sort_order||0;$('published').checked=item?.published??true;$('editor-heading').textContent=id?'추천 도서 수정':'추천 도서 등록';$('editor').hidden=false;renderPhotos();$('title').focus();}
$('new').onclick=()=>open(null);$('cancel').onclick=()=>{$('editor').hidden=true;};$('logout').onclick=()=>{window.JAKAdminSession.clear();token=null;images=[];$('workspace').hidden=true;$('login').hidden=false;message('로그아웃했습니다.');};
$('login').onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{const data=await api('/api/admin','POST',{action:'login',email:$('email').value,password:$('password').value});token=data.token;window.JAKAdminSession.save(token,data.expires_in,data.refresh_token);$('password').value='';await load();message('로그인했습니다.');}catch(e){message(e.message);}finally{b.disabled=false;}};
$('editor').onsubmit=async e=>{e.preventDefault();if(busy)return;if(!recommendationEditor.innerText.trim()){message('작가 추천내용을 입력해 주세요.');recommendationEditor.focus();return;}if(!images.length){message('사진을 한 장 이상 등록해 주세요.');return;}busy=true;$('save').disabled=true;try{await api('/api/books',id?'PATCH':'POST',{id,title:$('title').value,recommendation_label:$('recommendation-label-input').value,...recommendationPayload(),images,photo_edits:Object.fromEntries(images.filter(src=>photoEdits[src]).map(src=>[src,photoEdits[src]])),sort_order:Number($('sort-order').value),published:$('published').checked});$('editor').hidden=true;await load();message('저장했습니다. Home에는 공개 도서 중 앞의 3개가 표시됩니다.');}catch(e){message(e.message);}finally{busy=false;$('save').disabled=false;}};

const canvas=$('crop-canvas'),ranges=[$('horizontal'),$('vertical'),$('zoom')];
let crop=null,drag=null,loadingCrop=false;
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
function bounds(){const w=cropImage.naturalWidth,h=cropImage.naturalHeight,size=Math.min(w,h)*Number(ranges[2].value)/100;return {x:(w-size)*Number(ranges[0].value)/100,y:(h-size)*Number(ranges[1].value)/100,size};}
function draw(){if(!cropImage)return;const b=bounds(),ctx=canvas.getContext('2d'),sx=canvas.width/cropImage.naturalWidth,sy=canvas.height/cropImage.naturalHeight,x=b.x*sx,y=b.y*sy,w=b.size*sx,h=b.size*sy;ctx.drawImage(cropImage,0,0,canvas.width,canvas.height);ctx.fillStyle='#0009';ctx.fillRect(0,0,canvas.width,y);ctx.fillRect(0,y+h,canvas.width,canvas.height-y-h);ctx.fillRect(0,y,x,h);ctx.fillRect(x+w,y,canvas.width-x-w,h);ctx.strokeStyle='#ffef32';ctx.lineWidth=2;ctx.strokeRect(x,y,w,h);ctx.fillStyle='#ffef32';for(const a of [x,x+w])for(const b of [y,y+h])ctx.fillRect(clamp(a-5,0,canvas.width-10),clamp(b-5,0,canvas.height-10),10,10);}
ranges.forEach(r=>r.oninput=draw);
function target(e){const rect=canvas.getBoundingClientRect(),b=bounds(),sx=rect.width/cropImage.naturalWidth,sy=rect.height/cropImage.naturalHeight,x=e.clientX-rect.left,y=e.clientY-rect.top,cx=Math.abs(x-b.x*sx)<=Math.abs(x-(b.x+b.size)*sx)?-1:1,cy=Math.abs(y-b.y*sy)<=Math.abs(y-(b.y+b.size)*sy)?-1:1,r=e.pointerType==='touch'?22:14;if(Math.abs(x-(b.x+(cx>0?b.size:0))*sx)<=r&&Math.abs(y-(b.y+(cy>0?b.size:0))*sy)<=r)return {cx,cy};if(x>=b.x*sx&&x<=(b.x+b.size)*sx&&y>=b.y*sy&&y<=(b.y+b.size)*sy)return {};return null;}
canvas.onpointerdown=e=>{if(e.button!==0||$('crop-use').disabled)return;const t=target(e);if(!t)return;e.preventDefault();drag={...bounds(),...t,x0:e.clientX,y0:e.clientY,id:e.pointerId};canvas.setPointerCapture(e.pointerId);};
canvas.onpointermove=e=>{if(!cropImage)return;if(!drag){const t=target(e);canvas.style.cursor=t?(t.cx?(t.cx===t.cy?'nwse-resize':'nesw-resize'):'move'):'default';return;}if(e.pointerId!==drag.id)return;const rect=canvas.getBoundingClientRect(),w=cropImage.naturalWidth,h=cropImage.naturalHeight,dx=(e.clientX-drag.x0)*w/rect.width,dy=(e.clientY-drag.y0)*h/rect.height;let {x,y,size}=drag;if(drag.cx){const ax=x+(drag.cx<0?size:0),ay=y+(drag.cy<0?size:0),limit=Math.min(drag.cx>0?w-ax:ax,drag.cy>0?h-ay:ay);size=clamp(size+(drag.cx*dx+drag.cy*dy)/2,Math.min(w,h)*.1,limit);ranges[2].value=100*size/Math.min(w,h);size=Math.min(w,h)*Number(ranges[2].value)/100;x=drag.cx>0?ax:ax-size;y=drag.cy>0?ay:ay-size;}else{x+=dx;y+=dy;}ranges[0].value=w>size?clamp(100*x/(w-size),0,100):50;ranges[1].value=h>size?clamp(100*y/(h-size),0,100):50;draw();};
canvas.onpointerup=e=>{if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);};canvas.onlostpointercapture=()=>{drag=null;};
async function openCrop(blob,index,meta){const url=URL.createObjectURL(blob);try{const image=new Image();image.src=url;await image.decode();cropImage=image;crop={blob,index,meta};const scale=Math.min(1,650/image.naturalWidth,480/image.naturalHeight);canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));const settings=meta?.settings||[50,50,100];ranges.forEach((r,i)=>r.value=settings[i]);$('crop-message').textContent=index>=0&&!meta?'이 사진은 이전에 잘린 이미지입니다. 현재 남아 있는 영역에서 수정할 수 있습니다.':'';draw();$('crop').showModal();}finally{URL.revokeObjectURL(url);}}
async function editCrop(i){if(loadingCrop||busy)return;loadingCrop=true;try{if(!config)config=await api('/api/admin?action=config');const meta=photoEdits[images[i]];const r=await readPhoto(meta?config.url+'/storage/v1/object/authenticated/book-originals/'+meta.name:images[i]);if(!r.ok)throw Error('사진 원본을 불러오지 못했습니다.');await openCrop(await r.blob(),i,meta);}catch(e){message(e.message);}finally{loadingCrop=false;}}
async function addFile(file){if(!file||loadingCrop||busy||$('crop').open)return;if(images.length>=20){message('사진은 최대 20장입니다.');return;}if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>25*1024*1024){message('25MB 이하 JPG, PNG, WebP 사진을 선택해 주세요.');return;}loadingCrop=true;try{await openCrop(file,-1,null);}catch(e){message('사진을 읽을 수 없습니다.');}finally{loadingCrop=false;}}
$('photos-input').onchange=e=>{const file=e.target.files[0];e.target.value='';addFile(file);};
const zone=$('drop-zone');zone.onclick=e=>{if(e.target!==$('photos-input'))$('photos-input').click();};zone.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('photos-input').click();}};zone.ondragover=e=>{e.preventDefault();zone.classList.add('dragover');};zone.ondragleave=()=>zone.classList.remove('dragover');zone.ondrop=e=>{e.preventDefault();zone.classList.remove('dragover');if(e.dataTransfer.files.length>1){message('크롭할 사진을 한 장씩 끌어다 놓아 주세요.');return;}addFile(e.dataTransfer.files[0]);};
$('crop-cancel').onclick=()=>$('crop').close();$('crop').oncancel=e=>{if($('crop-use').disabled)e.preventDefault();};$('crop').onclose=()=>{crop=null;cropImage=null;drag=null;};
async function upload(bucket,path,blob){const r=await fetch(config.url+'/storage/v1/object/'+bucket+'/'+path,{method:'POST',headers:{apikey:config.key,Authorization:'Bearer '+await window.JAKAdminSession.token(),'Content-Type':blob.type},body:blob});if(!r.ok)throw Error('사진 업로드에 실패했습니다. 다시 시도해 주세요.');}
$('crop-use').onclick=async()=>{$('crop-use').disabled=true;$('crop-cancel').disabled=true;try{if(!config)config=await api('/api/admin?action=config');const b=bounds(),output=document.createElement('canvas');output.width=output.height=Math.min(1600,Math.max(1,Math.round(b.size)));output.getContext('2d').drawImage(cropImage,b.x,b.y,b.size,b.size,0,0,output.width,output.height);const blob=await new Promise(r=>output.toBlob(r,'image/jpeg',.92));if(!blob)throw Error('사진 변환에 실패했습니다.');if(!crop.meta){const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[crop.blob.type];if(!ext)throw Error('지원하지 않는 원본 형식입니다.');const name=crypto.randomUUID()+'.'+ext;await upload('book-originals',name,crop.blob);crop.meta={name};}const isTest=config.url==='https://qrbavxempotptnmflqoq.supabase.co';if(blob.size>4*1024*1024)throw Error('크롭 사진은 최대 4MB입니다.');const path=(isTest?'':'books/')+crypto.randomUUID()+'.jpg';const bucket=isTest?'book-originals':'book-media';await upload(bucket,path,blob);const src=config.url+'/storage/v1/object/'+(isTest?'authenticated/':'public/')+bucket+'/'+path;photoEdits[src]={name:crop.meta.name,settings:ranges.map(r=>Number(r.value))};if(crop.index<0)images.push(src);else images[crop.index]=src;renderPhotos();$('crop').close();message('크롭을 적용했습니다. 도서 저장 버튼을 눌러 반영해 주세요.');}catch(e){$('crop-message').textContent=e.message;}finally{$('crop-use').disabled=false;$('crop-cancel').disabled=false;}};

if(token)load().catch(e=>message(e.message));})();
