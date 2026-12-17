export function createClasses({state, el, document, grid, service, isNew, importing, draft,
  notice, controls, rosterAction, clear, emptyList, display}) {
  let classes = [];
  const selectedClass=()=>classes.find(item=>item.id===state.term);
  const classTitle=()=>selectedClass()?.name || el('className').value.trim() || '新班級';
  function bindClasses(result){
    if(!Array.isArray(result.classes)) throw Error('Missing classes');
    classes=result.classes;
    state.term=result.term;
    if(!isNew() && !selectedClass()) throw Error('Missing class');
    state.renaming=false;
    el('className').value='';
    const select=el('classPicker');
    select.replaceChildren();
    for(const c of [{id:'@new',name:'＋ 新班級'},...classes]) {
      const option=document.createElement('option');
      option.value=c.id;option.textContent=c.name;
      select.append(option);
    }
    select.value=state.term;
  }
  function classControls(){
    const create=isNew(), locked=grid.blockedGrid() || draft() || importing() || state.renaming;
    el('classPicker').disabled=locked;
    el('classPicker').hidden=!classes.length || state.renaming;
    el('className').hidden=!(create || state.renaming);
    el('className').disabled=state.busy || grid.locked || !state.loaded;
    el('createClass').hidden=!create || importing() || el('sheet').hidden;
    el('createClass').disabled=!grid.dirty || !state.loaded || state.busy || grid.locked || grid.invalid;
    el('renameClass').disabled=locked || create || !state.loaded;
    el('saveName').hidden=el('cancelName').hidden=!state.renaming;
    el('saveName').disabled=el('cancelName').disabled=state.busy;
    if(create) {
      el('history').disabled=el('replace').disabled=el('importMode').disabled=true;
      el('saveGrid').hidden=true;
    }
    if(state.renaming) {
      for(const id of ['seat','studentName','save','discard']) el(id).disabled=true;
      for(const id of ['back','refresh','bulk','directFile','history','replace','toggleForm','addRow']) el(id).disabled=true;
      grid.lockFields();
    }
  }
  function nameOK(){
    const text=el('className').value.trim();
    if(text && text.length<=100 && !text.startsWith('=') && !/[\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/.test(text)) return true;
    notice('請輸入班級名稱，例如 新學年二年甲班。',true);
    el('className').focus();return false;
  }
  function nameError(code){
    if(code!=='EXISTS' && code!=='NAME') return false;
    notice(code==='EXISTS'?'這個班名已存在，請換個名稱。原班級和草稿都保留。':'請檢查班級名稱。',true);
    return true;
  }
  el('classPicker').onchange=()=>{
    if(el('classPicker').disabled) return;
    state.term=el('classPicker').value;
    el('className').value='';
    rosterAction();
  };
  el('renameClass').onclick=()=>{
    if(el('renameClass').disabled) return;
    state.renaming=true;
    el('className').value=classTitle();
    controls();el('className').focus();el('className').select?.();
    notice('修改班名會保留原有學生與座號。');
  };
  el('cancelName').onclick=()=>{
    state.renaming=false;el('className').value='';controls();notice('已取消更名。');
  };
  el('saveName').onclick=async()=>{
    if(!state.renaming || state.busy || !nameOK()) return;
    const serial=++state.rosterRequest;
    state.busy=true;controls();notice('正在更新班名…');
    try {
      const result=await service.revise(state.term,{mode:'rename',oldName:classTitle(),className:el('className').value.trim()});
      if(serial!==state.rosterRequest) return;
      if(nameError(result.error)) return;
      if(result.error || result.term!==state.term) {
        state.renaming=false;el('className').value='';
        emptyList();notice('無法核對班級名稱。請重新讀取。',true);return;
      }
      bindClasses(result);
      display(result.students);
      notice('已更新班級名稱。');
    } catch {
      if(serial===state.rosterRequest) clear('無法確認變更，請重新登入。',true);
    } finally { if(serial===state.rosterRequest){state.busy=false;controls();} }
  };
  el('createClass').onclick=()=>{
    if(!el('createClass').disabled && nameOK()) grid.saveDraft();
  };
  el('className').onkeydown=e=>{
    if(e.isComposing || e.key!=='Enter') return;
    e.preventDefault();
    if(state.renaming) el('saveName').onclick();
    else if(importing()) el('applyBatch').onclick();
    else if(grid.dirty) el('createClass').onclick();
    else grid.cellFocus(0,1);
  };
  el('className').oninput=()=>{
    if(state.renaming) return;
    if(importing()) el('importTitle').textContent='批次匯入 · '+classTitle();
    if(grid.dirty && !grid.invalid) notice('按「儲存班級」或 Enter 完成首次儲存。');
  };

  return {
    bindClasses, nameOK, nameError, classTitle, classControls,
    reset() {
      classes = [];
      state.renaming = false;
      el('classPicker').replaceChildren();
      el('className').value = '';
    }
  };
}
