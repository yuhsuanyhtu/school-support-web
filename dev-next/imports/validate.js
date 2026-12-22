export function rosterPreview(rows, current) {
  if (!rows.length) throw Error('檔案沒有資料。');
  const headers = rows[0].cells.map(x => x.trim().toLowerCase());
  function column(labels,optional=false) {
    const indexes = [];
    headers.forEach((h,i) => { if (labels.includes(h)) indexes.push(i); });
    if(optional && !indexes.length) return -1;
    if (indexes.length !== 1) throw Error('第一列需要「姓名」，「座號」可選填。欄名不可重複。');
    return indexes[0];
  }
  const seatIndex = column(['座號','座号','seat','seat number','seat no.'],true);
  const nameIndex = column(['姓名','學生姓名','学生姓名','name','student name']);
  if (rows.length < 2) throw Error('請在表頭下方加入學生。');
  if (rows.length > 501) throw Error('每次最多 500 人。');
  const data = rows.slice(1).map(({line,cells}) => ({
    line,seat:(cells[seatIndex] || '').trim().replace(/^0+(?=\d)/,''),name:(cells[nameIndex] || '').trim()
  }));
  const counts = new Map();
  for (const {seat} of data) counts.set(seat,(counts.get(seat)||0)+1);
  return data.map(item => {
    const {seat,name} = item;
    const problems = [];
    if (seat && !/^[1-9][0-9]{0,8}$/.test(seat)) problems.push('座號須為正整數');
    else if (seat) {
      if (counts.get(seat)>1) problems.push('檔案內重號');
      if (current.has(seat)) problems.push('名冊已有此座號');
    }
    if (!name) problems.push('缺少姓名');
    else if (name.length>100 || /[\x00-\x1f\x7f]/.test(name) || name.startsWith('=')) problems.push('姓名格式錯誤');
    return {...item,error:problems.join('、')};
  });
}
