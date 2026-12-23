export function createCells({onAppend,document, el, linesOf, isComposing, beginComposition, endComposition, inspectGrid, pasteCells, canRemove, removeLine}) {
  function cellFocus(row,col) {
    const field=linesOf()[row]?.fields[col];
    if (field) { field.focus(); field.select?.(); }
  }
  function appendLine(item={seat:'',name:''},target=el('gridRows')) {
    const r={...item,fields:[],problem:'',tr:document.createElement('tr')};
    const index=document.createElement('td');
    index.textContent=String(linesOf().length+1);
    r.tr.append(index);
    for(const [col,key] of ['seat','name'].entries()) {
      const td=document.createElement('td'), field=document.createElement('input');
      field.value=key==='seat' && r.seat?r.seat.padStart(2,'0'):r[key];
      field.autocomplete='off';
      field.spellcheck=false;
      field.placeholder=key==='seat'?'':(!linesOf().length?'貼上 Excel 名冊或輸入姓名':'');
      field.setAttribute('aria-label','第 '+(linesOf().length+1)+' 列'+(key==='seat'?'座號':'姓名'));
      if(key==='seat') field.inputMode='numeric';
      field.oncompositionstart=()=>{beginComposition();};
      field.oncompositionend=()=>{endComposition();field.oninput();};
      field.oninput=()=>{
        r[key]=field.value;
        if (r===linesOf().at(-1) && (r.name || r.seat)) appendLine();
        inspectGrid();
      };
      field.onpaste=event=>pasteCells(event,linesOf().indexOf(r),col);
      field.onkeydown=event=>{
        if(event.isComposing || isComposing()) return;
        const i=linesOf().indexOf(r);
        let next;
        if(event.key==='Enter'||event.key==='ArrowDown') next=[i+(event.shiftKey?-1:1),col];
        if(event.key==='ArrowUp') next=[i-1,col];
        if(event.key==='Tab' && !(col===1 && !event.shiftKey && (r.id || r.passwordDraft))) next=event.shiftKey?(col?[i,0]:[i-1,1]):(col?[i+1,0]:[i,1]);
        if(next && linesOf()[next[0]]) {event.preventDefault();cellFocus(...next);}
      };
      r.fields.push(field);
      td.append(field);
      if(key==='name') { r.note=document.createElement('span'); td.append(r.note); }
      r.tr.append(td);
    }
    r.numberCell=document.createElement('td');
    r.secret=document.createElement('td');
    r.tr.append(r.numberCell,r.secret);
    const actions=document.createElement('td');
    r.actions=actions;
    r.remove=document.createElement('button');
    r.remove.type='button';
    r.remove.textContent='刪除';
    r.remove.setAttribute('aria-label','刪除第 '+(linesOf().length+1)+' 列');
    r.remove.onclick=()=>{ if (canRemove()) removeLine(r); };
    actions.append(r.remove);
    markSeat(r);
    r.tr.append(actions);
    linesOf().push(r);
    onAppend?.(r);
    target.append(r.tr);
  }
  function markSeat(r){
    const missing=!!r.name.trim() && !r.seat.trim();
    r.tr.dataset.missing=String(missing);
    r.fields[0].placeholder=missing?'待補':'';
    r.fields[0].setAttribute('title',missing?'請老師補填座號，可先儲存':'座號由老師填寫');
  }

  return {cellFocus, appendLine, markSeat};
}
