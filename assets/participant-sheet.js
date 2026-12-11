(function participantSpreadsheet(){
 'use strict';
 const te=new TextEncoder(),td=new TextDecoder();
 const maxZip=3*1024*1024,maxPlain=15*1024*1024;
 const fail=m=>{throw Error(m)};
 const xml=s=>{const d=new DOMParser().parseFromString(s,'application/xml');if(d.querySelector('parsererror'))fail('엑셀 XML을 읽을 수 없습니다.');return d};
 const tags=(n,k)=>Array.from(n.getElementsByTagNameNS('*',k));
 const crc=b=>{let c=0xffffffff;for(const x of b){c^=x;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0};
 function delimited(text){
  text=String(text).replace(/^\uFEFF/,'');const delim=text.split(/\r?\n/,1)[0].includes('\t')?'\t':',';
  let rows=[],row=[],s='',quoted=false;
  for(let i=0;i<text.length;i++){
   const ch=text[i];
   if(quoted){if(ch==='"'){if(text[i+1]==='"'){s+='"';i++;}else quoted=false;}else s+=ch;continue;}
   if(ch==='"'&&!s){quoted=true;continue;}
   if(ch===delim){row.push(s);s='';continue;}
   if(ch==='\n'||ch==='\r'){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(s);if(row.some(v=>v.trim()))rows.push(row);row=[];s='';continue;}
   s+=ch;
  }
  if(quoted)fail('닫히지 않은 따옴표가 있습니다.');
  row.push(s);if(row.some(v=>v.trim()))rows.push(row);
  if(rows.length>201||rows.some(r=>r.length>40))fail('한 번에 머리글 포함 201행, 40열까지 등록할 수 있습니다.');
  return {rows,date1904:false};
 }
 async function unzip(buffer){
  const b=new Uint8Array(buffer),v=new DataView(buffer);
  if(b.length>maxZip||b.length<22)fail('엑셀 파일은 3MB 이하여야 합니다.');
  let e=-1;for(let p=b.length-22;p>=Math.max(0,b.length-65557);p--)if(v.getUint32(p,true)===0x06054b50&&p+22+v.getUint16(p+20,true)===b.length){e=p;break;}
  if(e<0||v.getUint16(e+4,true)||v.getUint16(e+6,true))fail('지원하지 않는 엑셀 파일입니다.');
  const count=v.getUint16(e+10,true),entries=new Map();let p=v.getUint32(e+16,true),total=0;
  if(count>1000)fail('엑셀 파일 구조가 너무 큽니다.');
  for(let i=0;i<count;i++){
   if(p+46>b.length||v.getUint32(p,true)!==0x02014b50)fail('엑셀 압축 구조 오류');
   const flags=v.getUint16(p+8,true),method=v.getUint16(p+10,true),checksum=v.getUint32(p+16,true),size=v.getUint32(p+20,true),plain=v.getUint32(p+24,true),n=v.getUint16(p+28,true),x=v.getUint16(p+30,true),c=v.getUint16(p+32,true),off=v.getUint32(p+42,true);
   if(p+46+n+x+c>b.length||flags&1||![0,8].includes(method))fail('암호화 또는 지원하지 않는 압축 파일입니다.');
   const name=td.decode(b.slice(p+46,p+46+n));p+=46+n+x+c;total+=plain;
   if(total>maxPlain||plain>maxPlain||off+30>b.length||v.getUint32(off,true)!==0x04034b50)fail('엑셀 압축 용량 제한을 초과했습니다.');
   const start=off+30+v.getUint16(off+26,true)+v.getUint16(off+28,true);
   if(start+size>b.length)fail('엑셀 압축 데이터가 손상되었습니다.');
   if(entries.has(name))fail('중복 엑셀 파일 항목입니다.');
   entries.set(name,{method,checksum,plain,bytes:b.slice(start,start+size)});
  }
  return async name=>{
   const f=entries.get(name);if(!f)return null;let result;
   if(f.method===0)result=f.bytes;
   else{
    if(!window.DecompressionStream)fail('이 브라우저는 XLSX 읽기를 지원하지 않습니다. CSV 또는 엑셀 복사·붙여넣기를 사용해 주세요.');
    const reader=new Blob([f.bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();const chunks=[];let n=0;
    try{while(true){const r=await reader.read();if(r.done)break;n+=r.value.length;if(n>f.plain||n>maxPlain)fail('엑셀 압축 크기 오류');chunks.push(r.value);}}finally{await reader.cancel().catch(()=>{});}
    result=new Uint8Array(n);let o=0;for(const q of chunks){result.set(q,o);o+=q.length;}
   }
   if(result.length!==f.plain||crc(result)!==f.checksum)fail('엑셀 파일 검증 오류');
   return td.decode(result);
  };
 }
 async function read(file){
  if(file.size>maxZip)fail('파일은 3MB 이하여야 합니다.');
  if(/\.(csv|tsv|txt)$/i.test(file.name))return delimited(await file.text());
  if(!/\.xlsx$/i.test(file.name))fail('XLSX, CSV, TSV 파일만 사용할 수 있습니다.');
  const get=await unzip(await file.arrayBuffer()),work=await get('xl/workbook.xml'),rel=await get('xl/_rels/workbook.xml.rels');
  if(!work||!rel)fail('엑셀 통합문서를 찾을 수 없습니다.');
  const w=xml(work),sheet=tags(w,'sheet')[0],rid=sheet?.getAttribute('r:id')||sheet?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id');
  const r=tags(xml(rel),'Relationship').find(x=>x.getAttribute('Id')===rid);
  if(!r||r.getAttribute('TargetMode')==='External')fail('첫 번째 워크시트를 찾을 수 없습니다.');
  let path=r.getAttribute('Target')||'';path=path.startsWith('/')?path.slice(1):'xl/'+path;
  if(!/^xl\/worksheets\/[^/]+\.xml$/.test(path))fail('지원하지 않는 워크시트 경로입니다.');
  const data=await get(path);if(!data)fail('워크시트 데이터가 없습니다.');
  const shared=await get('xl/sharedStrings.xml'),strings=shared?tags(xml(shared),'si').map(x=>tags(x,'t').map(t=>t.textContent).join('')):[];
  const rows=[];
  for(const row of tags(xml(data),'row')){
   const cells=[];
   for(const cell of tags(row,'c')){
    const ref=cell.getAttribute('r')||'',m=/^([A-Z]+)\d+$/.exec(ref);if(!m)continue;
    let col=0;for(const a of m[1])col=col*26+a.charCodeAt(0)-64;col--;
    const type=cell.getAttribute('t'),val=tags(cell,'v')[0]?.textContent??'';
    if(tags(cell,'f').length)fail('수식이 포함된 셀이 있습니다. 값으로 붙여넣은 뒤 등록해 주세요.');
    const s=type==='s'?strings[Number(val)]??'':type==='inlineStr'?tags(cell,'t').map(t=>t.textContent).join(''):val;
    if(s&&col>=40)fail('최대 40열까지 지원합니다.');
    if(col<40)cells[col]=s;
   }
   if(cells.some(v=>String(v??'').trim()))rows.push(Array.from(cells,v=>v??''));
   if(rows.length>201)fail('머리글 포함 최대 201행까지 지원합니다.');
  }
  return {rows,date1904:['1','true'].includes(tags(w,'workbookPr')[0]?.getAttribute('date1904'))};
 }
 const esc=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
 function makeZip(files){
  const local=[],central=[];let offset=0,total=0;
  for(const [name,value] of files){const n=te.encode(name),b=te.encode(value),c=crc(b);const l=new Uint8Array(30+n.length),v=new DataView(l.buffer);
   v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint32(14,c,true);v.setUint32(18,b.length,true);v.setUint32(22,b.length,true);v.setUint16(26,n.length,true);l.set(n,30);
   const d=new Uint8Array(46+n.length),w=new DataView(d.buffer);w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(8,0x800,true);w.setUint32(16,c,true);w.setUint32(20,b.length,true);w.setUint32(24,b.length,true);w.setUint16(28,n.length,true);w.setUint32(42,offset,true);d.set(n,46);
   local.push(l,b);central.push(d);offset+=l.length+b.length;total+=d.length;
  }
  const e=new Uint8Array(22),v=new DataView(e.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,files.length,true);v.setUint16(10,files.length,true);v.setUint32(12,total,true);v.setUint32(16,offset,true);
  return new Blob([...local,...central,e],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
 }
 function col(i){let s='';for(let n=i+1;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s}
 function download(rows,filename){
  const head='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const worksheet=head+'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+rows.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((c,j)=>'<c r="'+col(j)+(i+1)+'" t="inlineStr"><is><t xml:space="preserve">'+esc(c)+'</t></is></c>').join('')+'</row>').join('')+'</sheetData></worksheet>';
  const blob=makeZip([['[Content_Types].xml',head+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'],['_rels/.rels',head+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],['xl/workbook.xml',head+'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="참가자" sheetId="1" r:id="rId1"/></sheets></workbook>'],['xl/_rels/workbook.xml.rels',head+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'],['xl/worksheets/sheet1.xml',worksheet]]);
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
 }
 window.JAKParticipantSheet=Object.freeze({read,delimited,download});
})();
