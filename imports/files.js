import {xlsxRows} from './excel.js?v=ecdad57';
import {parseCSV} from './delimited.js?v=ecdad57';

export async function readRosterFile(file) {
  if(!file || file.size>2*1024*1024) throw Error('請選擇 2 MB 以內的名冊檔。');
  const bytes=new Uint8Array(await file.arrayBuffer());
  if (/\.xlsx$/i.test(file.name)) return xlsxRows(bytes);
  if (!/\.csv$/i.test(file.name)) throw Error('請使用 Excel (.xlsx) 或 UTF-8 CSV。');
  let text;
  try { text=new TextDecoder('utf-8',{fatal:true}).decode(bytes); }
  catch { throw Error('請將名冊另存為 CSV UTF-8 格式。'); }
  if (text.includes('\x00')) throw Error('請使用 CSV UTF-8 格式。');
  return {rows:parseCSV(text),source:'CSV'};
}
