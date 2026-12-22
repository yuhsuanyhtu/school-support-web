export function mountSubjects({document,el,api,signedIn,show}) {
  const dialog=el('subjectsDialog'),list=el('subjectList'),status=el('subjectStatus');
  let rows=[],base,serial=0;
  function close() {
    serial++;rows=[];base=null;list.replaceChildren();status.textContent='';
    if(dialog.open) dialog.close();
  }
  function draw() {
    list.replaceChildren();
    rows.forEach((item,i)=>{
      const line=document.createElement('div');
      for(const key of ['name','weight']) {
        const field=document.createElement('input');
        field.value=item[key];field.setAttribute('aria-label',(i+1)+(key==='name'?' 科目':' 權重'));
        if(key==='weight') {field.type='number';field.min='0';field.max='1000';field.step='0.01';}
        else field.maxLength=30;
        field.oninput=()=>{item[key]=field.value;total();};
        line.append(field);
      }
      for (const [text,delta] of [['↑',-1],['↓',1],['移除',0]]) {
        const button=document.createElement('button');button.type='button';button.textContent=text;
        button.disabled=delta===0?rows.length===1:i+delta<0||i+delta>=rows.length;
        button.onclick=()=>{rows.splice(i,1);if(delta)rows.splice(i+delta,0,item);draw();};
        line.append(button);
      }
      list.append(line);
    });
    total();
  }
  function total() {
    status.textContent=rows.length+' 科，權重合計 '+Number(rows.reduce((s,r)=>s+Number(r.weight),0).toFixed(2));
  }
  el('addSubject').onclick=()=>{if(rows.length<60){rows.push({id:'',name:'',weight:1});draw();}};
  el('subjectCancel').onclick=close;
  dialog.oncancel=e=>{e.preventDefault();close();};
  const save=el('subjectSave');
  save.onclick=async()=>{
    const items=rows.map(r=>({id:r.id,name:r.name.trim(),weight:String(r.weight).trim()===''?null:Number(r.weight)}));
    if(items.some(r=>!r.name||!Number.isFinite(r.weight)||r.weight<0||r.weight>1000||Number(r.weight.toFixed(2))!==r.weight)||
      new Set(items.map(r=>r.name)).size!==items.length||!items.some(r=>r.weight>0)) {
      status.textContent='科目需有名稱且不重複。權重須介於 0 和 1000，最多兩位小數，合計需大於 0。';return;
    }
    const n=++serial;
    el('subjectFields').disabled=true;
    status.textContent='儲存中…';
    try {
      const data=await api.subjects(base.classId,base.sitting,base.revision,items);
      if(n!==serial||!signedIn()) return;
      if(data.error==='INVALID') {status.textContent='請核對科目、名稱長度及權重。';return;}
      if(!data.plan || data.classId!==base.classId || data.sitting!==base.sitting) throw Error();
      close();show(data);
    } catch {
      if(n===serial) {save.disabled=true;status.textContent='請關閉並重新讀取，確認設定有無變更。';}
    } finally {el('subjectFields').disabled=false;}
  };
  return {close,open(data){
    base=data;rows=data.plan.items.map(s=>({...s}));save.disabled=false;
    draw();dialog.showModal();
  }};
}
