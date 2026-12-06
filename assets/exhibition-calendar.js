'use strict';
(function(root){
 const dayKey=(y,m,d)=>new Date(Date.UTC(y,m-1,d)).toISOString().slice(0,10);
 const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function layout(year,month,exhibitions,closures,holidays){
  const last=new Date(Date.UTC(year,month,0)).getUTCDate();
  const closed=new Set(closures.filter(e=>e.category==='closure').map(e=>e.event_date));
  const days=Array.from({length:last+1},()=>[]);
  const sorted=[...exhibitions].sort((a,b)=>a.event_date.localeCompare(b.event_date)||a.id.localeCompare(b.id));
  for(const event of sorted){
   let segment=null;
   for(let d=1;d<=last;d++){
    const date=dayKey(year,month,d),weekday=new Date(Date.UTC(year,month-1,d)).getUTCDay();
    if(date==='2026-10-22'||date<event.event_date||date>event.event_end_date||weekday<2||holidays[date]||closed.has(date)){segment=null;continue;}
    if(!segment)segment={start:d,end:d,event};
    segment.end=d;
    days[d].push(segment);
   }
  }
  // Reserve one row per overlapping segment so the band stays level across adjacent cells.
  const lanes=[];
  for(let d=1;d<=last;d++)for(const s of days[d]){
   if(s.start!==d)continue;
   const free=lanes.findIndex(end=>end<d);
   s.lane=free<0?lanes.length:free;
   lanes[s.lane]=s.end;
  }
  return days;
 }
 function bands(segments,day){
  const slots=[];
  for(const s of segments||[]){
   const first=s.start===day,last=s.end===day,title='전시 · '+s.event.title;
   slots[s.lane]='<span class="ex-band'+(first?' ex-first':'')+(last?' ex-last':'')+'" title="'+escape(title)+'">'+
    (first?'<span class="ex-caption" style="--days:'+(s.end-day+1)+'">'+escape(title)+'</span>':'')+'</span>';
  }
  return Array.from(slots,v=>v||'<span class="ex-space"></span>').join('');
 }
 const api={layout,bands};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.ExhibitionCalendar=api;
})(globalThis);
