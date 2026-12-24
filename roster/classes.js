export function createClasses({state, el, document, window, grid, service, isNew, importing, draft,
  notice, controls, rosterAction, clear, emptyList, display}) {
  let classes = [];
  const dialog=el('retireDialog');
  let retireReview=null;
  // Native dialog supplies modal focus containment and inert background.
  // Resolve exactly once and erase the target on cancel, confirm or session reset.
  function finishRetireReview(confirmed=false){
    const pending=retireReview;
    retireReview=null;
    el('retireConfirm').disabled=true;
    el('retireTarget').textContent=el('retireDetail').textContent='';
    el('retireHeading').textContent='確認處理班級名冊';
    el('retireConfirm').textContent='確認';
    if(dialog.open) dialog.close();
    pending?.resolve(confirmed);
  }
  function reviewRetire(preview){
    if(retireReview || dialog.open) throw Error('RETIRE_REVIEW_ACTIVE');
    const archive=preview.action==='archive';
    const action=archive?'封存':'刪除';
    el('retireHeading').textContent=action+'班級名冊？';
    // Use textContent only; the class name originates from the current server preview.
    el('retireTarget').textContent='「'+preview.className+'」 · '+preview.students+' 人';
    el('retireDetail').textContent=(archive
      ? '已有成績或開放紀錄，舊名冊及成績將保留為唯讀封存。'
      : '沒有成績，舊名冊將刪除，不能還原為原班級。')
      +' 將立即建立同名空白班級，不會保留舊班的學生或帳密於新班。';
    el('retireConfirm').textContent=archive?'確認封存並重建':'確認刪除並重建';
    el('retireConfirm').disabled=false;
    return new Promise((resolve,reject)=>{
      retireReview={resolve};
      try {dialog.showModal();el('retireCancel').focus();}
      catch(error){reject(error);finishRetireReview(false);}
    });
  }
  el('retireCancel').onclick=()=>finishRetireReview(false);
  el('retireConfirm').onclick=()=>{
    if(dialog.open && retireReview && !el('retireConfirm').disabled) finishRetireReview(true);
  };
  dialog.oncancel=e=>{e.preventDefault();finishRetireReview(false);};
  // An unexpected close is a cancellation, never approval. Ignore queued close
  // from a prior dialog if a newer review is open.
  dialog.onclose=()=>{if(!dialog.open && retireReview) finishRetireReview(false);};
  const selectedClass=()=>classes.find(item=>item.id===state.term);
  const isArchived=()=>!!selectedClass()?.archived;
  const classTitle=()=>selectedClass()?.name || el('className').value.trim() || '新班級';
  function bindClasses(result){
    if(!Array.isArray(result.classes)) throw Error('Missing classes');
    classes=result.classes;
    state.term=result.term;
    if(!isNew() && !selectedClass()) throw Error('Missing class');
    state.archived=isArchived();
    state.renaming=false;
    el('className').value='';
    const select=el('classPicker');
    select.replaceChildren();
    for(const c of [{id:'@new',name:'＋ 新班級'},...classes]) {
      const option=document.createElement('option');
      option.value=c.id;option.textContent=c.archived?'封存 · '+c.name:c.name;
      select.append(option);
    }
    select.value=state.term;
  }
  function classControls(){
    const create=isNew(), archived=isArchived();
    const locked=grid.blockedGrid() || draft() || importing() || state.renaming;
    el('classPicker').disabled=grid.blockedPicker() || draft() || importing() || state.renaming;
    el('classPicker').hidden=!classes.length || state.renaming;
    el('className').hidden=!(create || state.renaming);
    el('className').disabled=state.busy || grid.locked || !state.loaded;
    el('createClass').hidden=!create || importing() || el('sheet').hidden;
    el('createClass').disabled=!grid.dirty || !state.loaded || state.busy || grid.locked || grid.invalid;
    el('renameClass').disabled=locked || create || archived || !state.loaded;
    el('retireClass').hidden=create || archived || !state.loaded;
    el('retireClass').disabled=locked || state.busy;
    el('saveName').hidden=el('cancelName').hidden=!state.renaming;
    el('saveName').disabled=el('cancelName').disabled=state.busy;
    if(create || archived) {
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
    if(el('classPicker').disabled || state.term===el('classPicker').value) return;
    try {window.performance?.mark('school-switch-start');} catch {}
    state.term=el('classPicker').value;
    state.archived=isArchived();
    el('className').value='';
    rosterAction();
    if(!el('classPicker').disabled) {try {window.performance?.mark('school-switch-accepted');} catch {}}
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
  el('retireClass').onclick=async()=>{
    if(el('retireClass').disabled || isNew() || isArchived()) return;
    const term=state.term,serial=++state.rosterRequest;
    state.busy=true;controls();notice('正在檢查班級是否已有成績…');
    try {
      const preview=await service.retire(term,{op:'inspect'});
      if(serial!==state.rosterRequest) return;
      if(!preview || preview.error || !['delete','archive'].includes(preview.action) ||
         preview.className!==selectedClass()?.name || !Number.isSafeInteger(preview.students) || preview.students<0 ||
         typeof preview.revision!=='string' || !/^[A-Za-z0-9_-]{43}=?$/.test(preview.revision)) {
        notice('無法核對班級資料，未執行。請重新讀取後再試。',true);return;
      }
      const action=preview.action==='archive'?'封存':'刪除';
      const confirmed=await reviewRetire(preview);
      if(serial!==state.rosterRequest || term!==state.term) return;
      if(!confirmed) {notice('已取消班級名冊處理；資料未變更。');return;}
      notice('正在'+action+'並建立乾淨班級…');
      const result=await service.retire(term,{op:'commit',revision:preview.revision,recreate:true});
      if(serial!==state.rosterRequest) return;
      if(['STALE','BUSY','CONSENT'].includes(result?.error)) {
        notice(result.error==='STALE'?'資料已變更，未執行。請重新讀取。':
          result.error==='BUSY'?'班級正忙，未執行。請重新讀取後再試。':'授權尚未完成，未執行。請重新讀取後再試。',true);
        return;
      }
      // A storage/transport failure or malformed response may mean the server
      // already wrote. Never retry automatically or present stale editable rows.
      if(result?.error || result?.action!==preview.action || !result.term || result.term===term ||
        !Array.isArray(result.students) || result.students.length || !Array.isArray(result.classes) ||
        !result.classes.some(c=>c.id===result.term && c.name===preview.className && !c.archived)) {
        emptyList();
        notice('無法確認結果。請先重新讀取核對，不要重複送出。',true);
        return;
      }
      bindClasses(result);
      state.loaded=true;
      display([],result.action==='archive'?'封存舊班並重建':'刪除舊班並重建');
      notice(result.action==='archive'?'舊班已封存；同名乾淨班級已建立。':'舊名冊已刪除；同名乾淨班級已建立。');
    } catch {
      if(serial===state.rosterRequest) clear('無法確認班級處理結果，請重新登入並核對。',true);
    } finally {
      if(serial===state.rosterRequest){
        state.busy=false;controls();el('rosterMenuButton').focus();
      }
    }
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
    bindClasses, nameOK, nameError, classTitle, classControls, isArchived,
    reset() {
      finishRetireReview(false);
      classes = [];
      state.archived = state.renaming = false;
      el('classPicker').replaceChildren();
      el('className').value = '';
    }
  };
}
