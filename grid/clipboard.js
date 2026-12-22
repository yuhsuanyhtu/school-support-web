import {parseCSV} from '../imports/delimited.js';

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
    throw Error('請從座號欄貼上四欄或兩欄，或從目標欄貼上一欄。每次 1–500 人。');
  }
  return {data, col};
}


// A rectangular Excel paste is one operation; preserve leading zeros and exact passwords.
export function parseFourPaste(text,col) {
  if(col!==0) throw Error('四欄請從座號欄開始貼上。整批未變更。');
  if(new TextEncoder().encode(text).length>2097152) throw Error('一次最多貼上 2 MB。');
  const data=parseCSV(text,'\t');
  const header=data[0]?.cells.map(v=>v.trim().toLowerCase())||[];
  if(data[0]?.line!==1) throw Error('請移除開頭空白列。整批未變更。');
  let firstLine=1;
  if(['座號','seat'].includes(header[0]) && ['姓名','name'].includes(header[1]) &&
     ['學號','學號（選填）','學號(選填)','student id','student number'].includes(header[2]) &&
     ['password','密碼'].includes(header[3]) && header.length===4) {data.shift();firstLine=2;}
  if(!data.length || data[0].line!==firstLine || data.length>500 || data.some((r,i)=>r.cells.length!==4 ||
      (i>0 && r.line!==data[i-1].line+1))) throw Error('請貼上連續四欄（座號、姓名、學號、Password），每次 1–500 人；不要留空白列。');
  return data.map(({cells},i)=>{
    const [rawSeat,rawName,number,password]=cells;
    const seat=rawSeat.trim().replace(/^0+(?=\d)/,''),name=rawName.trim();
    if((seat && !/^[1-9]\d{0,8}$/.test(seat)) || !name || name.length>100 || name.startsWith('=') ||
       /[\x00-\x1f\x7f]/.test(name) || (number && !/^[A-Za-z0-9-]{1,32}$/.test(number)) ||
       (password && (password.length<8 || password.length>64 || /[\s\x00-\x1f\x7f]/.test(password))))
      throw Error('第 '+(i+1)+' 列格式錯誤：請檢查座號、姓名、學號及 Password。整批未變更。');
    return {seat,name,number,password};
  });
}

export function validateFourRows(rows) {
  const seats=rows.map(r=>r.seat).filter(Boolean),numbers=rows.map(r=>r.number).filter(Boolean);
  if(new Set(seats).size!==seats.length || new Set(numbers).size!==numbers.length)
    throw Error('座號或學號重複。整批未變更。');
}
