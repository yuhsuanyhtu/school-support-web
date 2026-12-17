// Read a bounded set of OOXML parts. No URLs, macros, embedded objects or formulas are executed.
function workbookParts(bytes) {
  const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
  const u16 = i => view.getUint16(i,true), u32 = i => view.getUint32(i,true);
  const decoder = new TextDecoder('utf-8',{fatal:true});
  const invalid = () => { throw Error('無法讀取 Excel，請另存為未加密的 .xlsx 或 UTF-8 CSV。'); };
  let end = bytes.length - 22;
  while (end >= 0 && end > bytes.length - 65558 && u32(end)!==0x06054b50) end--;
  if (end<0 || u32(end)!==0x06054b50 || u16(end+10)>1024) invalid();
  const parts = new Map();
  let pos = u32(end+16);
  for (let i=0;i<u16(end+10);i++) {
    if (pos+46>end || u32(pos)!==0x02014b50 || (u16(pos+8)&1)) invalid();
    const fileName = decoder.decode(bytes.subarray(pos+46,pos+46+u16(pos+28)));
    if (parts.has(fileName)) invalid();
    parts.set(fileName,{offset:u32(pos+42),size:u32(pos+24),packed:u32(pos+20),method:u16(pos+10),crc:u32(pos+16)});
    pos+=46+u16(pos+28)+u16(pos+30)+u16(pos+32);
  }
  let budget = 8*1024*1024;
  return async (key,optional=false) => {
    const part=parts.get(key);
    if (!part && optional) return null;
    if (!part || (budget-=part.size)<0 || part.offset+30>end || u32(part.offset)!==0x04034b50) invalid();
    const from=part.offset+30+u16(part.offset+26)+u16(part.offset+28);
    if (from+part.packed>end) invalid();
    let data=bytes.subarray(from,from+part.packed);
    if (part.method===8) {
      const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
      data=new Uint8Array(part.size);
      let p=0;
      for (;;) {
        const {done,value}=await reader.read();
        if (done) break;
        if (p+value.length>data.length) { await reader.cancel(); invalid(); }
        data.set(value,p);
        p+=value.length;
      }
      if (p!==part.size) invalid();
    } else if (part.method!==0 || data.length!==part.size) invalid();
    let crc=-1;
    for (const b of data) {
      crc^=b;
      for(let k=0;k<8;k++) crc=(crc>>>1)^((crc&1)?0xedb88320:0);
    }
    if ((~crc>>>0)!==part.crc) invalid();
    const xml = decoder.decode(data);
    if (/<!DOCTYPE|<!ENTITY/i.test(xml)) invalid();
    const doc = new DOMParser().parseFromString(xml,'application/xml');
    if (doc.getElementsByTagName('parsererror').length) invalid();
    return doc;
  };
}

export async function xlsxRows(bytes) {
  const part = workbookParts(bytes);
  const tags=(node,key)=>Array.from(node.getElementsByTagNameNS('*',key));
  const book=await part('xl/workbook.xml');
  const sheet=tags(book,'sheet').find(s=>!s.getAttribute('state') || s.getAttribute('state')==='visible');
  if (!sheet) throw Error('Excel 沒有可見的工作表。');
  const rels=await part('xl/_rels/workbook.xml.rels');
  const id=sheet.getAttribute('r:id') || Array.from(sheet.attributes).find(a=>a.localName==='id')?.value;
  const ref=tags(rels,'Relationship').find(r=>r.getAttribute('Id')===id);
  const target=(ref?.getAttribute('Target')||'').replace(/^\/?xl\//,'');
  if (!/^worksheets\/[a-z0-9_-]+\.xml$/i.test(target)) throw Error('找不到工作表，請改用 CSV。');
  const src=await part('xl/'+target);
  const strings=await part('xl/sharedStrings.xml',true);
  const literal=node=>tags(node,'t').map(t=>t.textContent).join('');
  const pool=strings?tags(strings,'si').map(literal):[];
  const rows=[];
  let units=0;
  for (const row of tags(src,'row')) {
    const cells=[];
    const line=Number(row.getAttribute('r'))||rows.length+1;
    for(const cell of tags(row,'c')) {
      const address=cell.getAttribute('r')||'';
      const col=address.match(/^[A-Z]+/)?.[0];
      if (!col) throw Error('請檢查第 '+line+' 列的欄位。');
      const index=Array.from(col).reduce((n,c)=>26*n+c.charCodeAt(0)-64,0)-1;
      const type=cell.getAttribute('t');
      const v=tags(cell,'v')[0]?.textContent||'';
      if (tags(cell,'f').length || type==='e') throw Error('第 '+line+' 列含公式或錯誤值，請將名冊另存為純值。');
      if (!v && type!=='inlineStr') continue;
      const value=type==='s'?pool[Number(v)]:type==='inlineStr'?literal(cell):v;
      if (value===undefined || index>511 || (units+=value.length)>2000000) throw Error('Excel 資料過大或格式異常。');
      cells[index]=value;
    }
    if(cells.some(x=>x.trim())) rows.push({line,cells});
    if(rows.length>501) throw Error('每次最多 500 人。');
  }
  return {rows,source:sheet.getAttribute('name')};
}
