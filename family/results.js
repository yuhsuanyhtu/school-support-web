export function renderResults({document,el,data}) {
  const select=el('exam'),rows=el('rows');
  el('resultHeading').textContent=data.name;
  el('classInfo').textContent=data.className+(data.seat?'　座號 '+data.seat.padStart(2,'0'):'');
  el('scores').hidden=!data.exams.length;
  el('empty').hidden=!!data.exams.length;
  select.replaceChildren();
  data.exams.forEach((exam,i)=>{
    const option=document.createElement('option');
    option.value=String(i); option.textContent=exam.name+(exam.view==='blended'?' · 含平時':exam.view==='exam'?' · 純月考':'');
    select.append(option);
  });
  function draw() {
    rows.replaceChildren();
    const item=data.exams[Number(select.value)];
    const summary=el('summary');
    summary.textContent='';
    el('unfilled').hidden=true;
    if (!item || !item.marks?.length) {summary.textContent='無資料';return;}
    const format=v=>Number.isFinite(v)?v.toFixed(2):'尚未提供';
    if (item.view) summary.textContent='平均 '+format(item.average)+'　班排 '+(item.classRank??'尚未提供')+
      '　校排 '+(item.schoolRank??'尚未提供');
    el('unfilled').hidden=!item.marks.includes('');
    item.subjects.forEach((subject,i)=>{
      const tr=document.createElement('tr'), th=document.createElement('th'), td=document.createElement('td');
      th.scope='row';th.textContent=subject;
      const mark=item.marks[i];
      const value=document.createElement('span');
      value.textContent=mark===''?'未登分':item.view && Number.isFinite(Number(mark))?Number(mark).toFixed(2):mark;
      value.className=mark===''?'pending':mark==='缺考'?'absent':'score';
      td.append(value);
      if (Number.isFinite(item.threshold) && mark!=='' && Number.isFinite(Number(mark))) {
        const pass=Number(mark)>=item.threshold;
        value.className=pass?'above':'below';
        const cue=document.createElement('small');
        cue.textContent=pass?' 達標':' 未達標';
        td.append(cue);
      }
      const comparison=item.comparisons?.[i];
      if (comparison) {
        const line=document.createElement('small');
        line.className='comparison';
        line.textContent=['平均','前標','均標','後標'].map((label,j)=>
          label+' '+format([comparison.mean,...comparison.bands][j])).join('　');
        td.append(line);
      }
      tr.append(th,td);rows.append(tr);
    });
  }
  select.onchange=draw;
  if (data.exams.length) {select.value='0';draw();}
}
