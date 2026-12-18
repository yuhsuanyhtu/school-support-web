import {parseCSV} from '../imports/delimited.js?v=ecdad57';

export function parsePaste(text, col, existing) {
  if (new TextEncoder().encode(text).length>2097152) throw Error('一次最多貼上 2 MB。');
  if (existing && /\n[ \t]*\r?\n/.test(text.trim())) throw Error('請移除中間的空白列，避免貼到錯誤的學生。');
  const data=parseCSV(text,'\t').map(row=>row.cells.map(cell=>cell.trim()));
  const first=data[0]||[];
  if(first.length===2) col=0;
  if(first.length===1 && (first[0]==='姓名' || (first[0]!=='座號' && data.some(row=>!/^\d+$/.test(row[0]))))) col=1;
  if(first.length===1 && first[0]==='座號') col=0;
  if (first[0]==='座號' && first[1]==='姓名' && col===0) data.shift();
  else if (first[0]==='姓名' && first[1]==='座號' && col===0) {
    data.shift(); data.forEach(row=>row.reverse());
  } else if(first.length===1 && first[0]===(col?'姓名':'座號')) data.shift();
  if (!data.length || data.length>500 || data.some(row=>row.length!==data[0].length || row.length+col>2)) {
    throw Error('請從座號欄貼上兩欄，或從目標欄貼上一欄。每次 1–500 人。');
  }
  return {data, col};
}
