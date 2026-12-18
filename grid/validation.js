import {cellData} from './rows.js?v=ecdad57';

export function validateGrid(lines, rows, markSeat) {
  const counts = new Map();
  for (const r of rows) counts.set(r.seat,(counts.get(r.seat)||0)+1);
  const problems=[], newCount=rows.filter(x=>!x.id).length;
  for(const [i,r] of lines.entries()) {
    const {seat,name}=cellData(r);
    r.problem='';
    if (r.id || seat || name || r.seat.trim()) {
      if (seat && !/^[1-9][0-9]{0,8}$/.test(seat)) r.problem='座號須為正整數';
      else if (seat && counts.get(seat)>1) r.problem='座號重複';
      else if (!name) r.problem='缺少姓名';
      else if(name.length>100 || name.startsWith('=') || /[\x00-\x1f\x7f]/.test(name)) r.problem='姓名格式錯誤';
      else if (!r.id && newCount>500) r.problem='一次最多新增 500 人';
    }
    markSeat(r);
    r.note.textContent=r.problem;
    r.tr.dataset.problem=String(!!r.problem);
    r.fields.forEach(input=>input.setAttribute('aria-invalid',String(!!r.problem)));
    if(r.problem) problems.push(i+1);
  }
  return problems;
}
