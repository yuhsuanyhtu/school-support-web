import {planPaste} from './paste.js?v=080';
import {validMark,scoreHint} from './rules.js?v=ecdad57';

export function markGrid({document,el,review,changed,notice}) {
  let fields=[], roster=[], subjects=[];
  function reset() {
    fields=[]; roster=[]; subjects=[];
    el('examScroll').dataset.single='false';
    el('examHeaders').replaceChildren();
    el('examRows').replaceChildren();
  }
  function style(field) {
    const invalid=!validMark(field.value);
    field.setAttribute('aria-invalid',String(invalid));
    field.title=invalid ? scoreHint : '';
    field.dataset.absent=String(field.value==='缺考');
  }
  function paste(event,r,c) {
    event.preventDefault();
    try {
      const text=event.clipboardData.getData('text/plain');
      if (!text) return;
      const edits=planPaste(text,roster,subjects,r,c);
      const previous=edits.filter(({r,c,value})=>fields[r][c].value && fields[r][c].value!==value);
      const apply=()=>{
        for (const {r,c,value} of edits) {
          const field=fields[r][c];
          field.value=value;
          style(field);
        }
        changed();
      };
      if (!previous.length) return apply();
      const cleared=previous.filter(x=>!x.value).length;
      review('將更改 '+(previous.length-cleared)+' 格已有分數，清空 '+cleared+' 格。','確認貼上',apply);
    } catch (e) { notice(e.message,true); }
  }
  function input(r,c) {
    const field=document.createElement('input');
    field.type='text';  field.autocomplete='off';
    field.spellcheck=false;
    field.value=roster[r].marks[c];
    field.setAttribute('aria-label',(roster[r].seat || '未填座號')+' '+roster[r].name+' '+subjects[c]);
    field.onfocus=()=>field.select();
    field.oninput=e=>{ style(field); if (!e.isComposing) changed(); };
    field.oncompositionend=()=>{ style(field); changed(); };
    field.onpaste=e=>paste(e,r,c);
    field.onkeydown=e=>{
      if (e.isComposing) return;
      const step={Enter:e.shiftKey?-1:1,ArrowDown:1,ArrowUp:-1}[e.key];
      if (step) {e.preventDefault(); fields[r+step]?.[c].focus();}
      if (e.key==='F2') {e.preventDefault(); field.value='缺考'; style(field); changed();}
    };
    style(field);
    return field;
  }
  function render(data) {
    reset();
    roster=data.students; subjects=data.subjects;
    el('examScroll').dataset.single=String(subjects.length===1);
    for (const text of ['座號','姓名',...subjects]) {
      const th=document.createElement('th'); th.scope='col'; th.textContent=text;
      el('examHeaders').append(th);
    }
    fields=roster.map((student,r)=>{
      const tr=document.createElement('tr');
      const seat=document.createElement('td'), name=document.createElement('th');
      seat.textContent=student.seat ? student.seat.padStart(2,'0') : '—';
      name.scope='row'; name.textContent=student.name; tr.append(seat,name);
      const row=subjects.map((_,c)=>{
        const td=document.createElement('td'), field=input(r,c);
        td.append(field); tr.append(td); return field;
      });
      el('examRows').append(tr);
      return row;
    });
    el('examScroll').scrollTop=el('examScroll').scrollLeft=0;
  }
  function read() {
    return fields.map((row,r)=>({id:roster[r].id,marks:row.map(field=>field.value)}));
  }
  return {reset,render,read,focusFirst:()=>fields[0]?.[0]?.focus(),lock:disabled=>fields.forEach(row=>row.forEach(field=>{field.disabled=disabled;}))};
}
