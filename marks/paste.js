export function validMark(value) {
  return value === '' || value === '缺考' || (value.length <= 24 && /^\d+(?:\.\d+)?$/.test(value));
}

// Do not drop empty rows. A blank must never shift scores to a different student.
export function planPaste(text, students, subjects, start, column) {
  if (text.length>2097152) throw Error('請分批貼上，每批最多 2 MB。');
  const rows = text.replace(/\r\n?/g,'\n').replace(/\n$/,'').split('\n')
    .map(line=>line.split('\t').map(s=>s.trim()));
  const first=rows[0];
  let labels=[], columns=first.map((_,i)=>column+i);
  if (first.some(s=>subjects.includes(s))) {
    rows.shift();
    if (first[0]==='座號') labels.push('座號');
    if (first[labels.length]==='姓名') labels.push('姓名');
    columns=first.slice(labels.length).map(s=>subjects.indexOf(s));
    if (columns.includes(-1) || new Set(columns).size!==columns.length) throw Error('請確認科目名稱，且每科只能有一欄。');
  } else if (first.length>subjects.length) {
    throw Error('如果包含座號或姓名，請一起複製表頭。');
  }
  if (!rows.length || start+rows.length>students.length ||
      columns.some(c=>c>=subjects.length)) throw Error('超出名冊或科目範圍，請核對起始格。');
  const edits=[];
  rows.forEach((values,i)=>{
    const r=start+i, student=students[r];
    if (values.length!==first.length) throw Error('第 '+(i+1)+' 列欄數不同，請重新複製。');
    labels.forEach((label,k)=>{
      const match=label==='座號' ? values[k].replace(/^0+(?=\d)/,'')===student.seat &&
        (student.seat!=='' || labels.includes('姓名')) : values[k]===student.name;
      if (!match) throw Error('第 '+(i+1)+' 列'+label+'和名冊不同，未貼上。');
    });
    columns.forEach((c,j)=>{
      const value=values[j+labels.length];
      if (!validMark(value)) throw Error('第 '+(i+1)+' 列的'+subjects[c]+'請填數字、缺考或留白。');
      edits.push({r,c,value});
    });
  });
  return edits;
}
