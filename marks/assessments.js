// The selected class owns the catalog. A label is never a write key.
const monthly=[{id:'E1',name:'第一次月考'},{id:'E2',name:'第二次月考'},
  {id:'C1',name:'第一次平時彙總（教師專用）'},{id:'C2',name:'第二次平時彙總（教師專用）'}];
export function assessmentControls({el,document,submit,toggle}) {
  const form=el('assessmentForm'), name=el('assessmentName'), subject=el('assessmentSubject');
  const error=el('assessmentError');
  function setOptions(items=[],selected='E1',available=[]) {
    subject.replaceChildren();
    for (const [value,label] of [['','不指定科目'],...available.map(s=>['custom:'+s,s]),['all','原始七科範本']]) {
      const option=document.createElement('option');option.value=value;option.textContent=label;
      subject.append(option);
    }
    subject.value='';
    const select=el('sitting');
    select.replaceChildren();
    for (const item of [...monthly,...items.slice().reverse()]) {
      const option=document.createElement('option');
      option.value=item.id;
      const label=item.subject==='all'?'七科':item.subject?.replace(/^custom:/,'');
      option.textContent=label ? item.name+' · '+label : item.name;
      select.append(option);
    }
    select.value=selected;
  }
  function lock(locked) {
    for (const control of [name,subject,el('assessmentCreate'),el('assessmentCancel')]) control.disabled=locked;
  }
  function warn(text) {
    lock(false);
    error.textContent=text;
    error.hidden=!text;
    if (text) name.focus();
  }
  function close() {
    form.hidden=true;
    name.value=subject.value='';
    warn('');
  }
  function cancel() {
    if (el('assessmentCancel').disabled) return;
    close(); toggle(false); el('examNew').focus();
  }
  el('examNew').onclick=()=>{
    if (el('examNew').disabled) return;
    close(); form.hidden=false; toggle(true); name.focus();
  };
  el('assessmentCancel').onclick=cancel;
  form.onkeydown=e=>{if (!e.isComposing && e.key==='Escape') {e.preventDefault();cancel();}};
  form.onsubmit=e=>{
    e.preventDefault();
    if (form.hidden || name.disabled) return;
    const title=name.value.trim();
    if (!title || title.startsWith('=')) return warn('請輸入考試名稱，開頭不能是等號。');
    warn(''); lock(true);
    return submit({name:title,subject:subject.value});
  };
  close();
  return {setOptions,close,warn};
}
