export function renderResults({document,el,data}) {
  const select=el('exam'),rows=el('rows');
  el('resultHeading').textContent=data.name;
  el('classInfo').textContent=data.className+(data.seat?'　座號 '+data.seat.padStart(2,'0'):'');
  el('scores').hidden=!data.exams.length;
  el('empty').hidden=!!data.exams.length;
  select.replaceChildren();
  data.exams.forEach((exam,i)=>{
    const option=document.createElement('option');
    option.value=String(i); option.textContent=exam.name;
    select.append(option);
  });
  function draw() {
    rows.replaceChildren();
    const item=data.exams[Number(select.value)];
    if (!item) return;
    el('unfilled').hidden=!item.marks.includes('');
    item.subjects.forEach((subject,i)=>{
      const tr=document.createElement('tr'), th=document.createElement('th'), td=document.createElement('td');
      th.scope='row';th.textContent=subject;
      const mark=item.marks[i];
      const value=document.createElement('span');
      value.textContent=mark===''?'未登分':mark;
      value.className=mark===''?'pending':mark==='缺考'?'absent':'score';
      td.append(value);tr.append(th,td);rows.append(tr);
    });
  }
  select.onchange=draw;
  if (data.exams.length) {select.value='0';draw();}
}
