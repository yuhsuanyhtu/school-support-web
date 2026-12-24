import {cellData, keyOf, byId} from './rows.js';
import {createCells} from './cells.js?v=01110';
import {parsePaste, parseFourPaste, validateFourRows} from './clipboard.js?v=01110';
import {showReview} from './review.js?v=01110';
import {bindToolbar} from './toolbar.js';
import {validateGrid} from './validation.js';
import {revision, bindSavedRows} from './commit.js';

export function createGrid({accounts, el, document, window, clock, state, history, service, notice, controls,
  draft, importing, isNew, signedIn, clear, seatReminder, rosterAction, display, emptyList,
  nameOK, nameError, bindClasses, showConsent}) {
  let original = [], lines = [], reviewChange = null, autosave, saving = false, uncertain = false;
  let fourNew = false, gridDirty = false, multiEdit = false, composing = false, gridSerial = 0;

  const {cellFocus, appendLine, markSeat} = createCells({
    onAppend:row=>{if(state.loaded) accounts.draft(row,lines);},
    document, el, linesOf: () => lines, isComposing: () => composing, inspectGrid, pasteCells,
    beginComposition() { composing = true; clock.clearTimeout(autosave); },
    endComposition() { composing = false; },
    canRemove: () => !state.archived && !accounts.busy && !saving && !state.busy && !uncertain && !reviewChange,
    removeLine(r) {
      if (!r.id) {
        const remaining=lines.filter(x=>x!==r);
        renderLines(remaining.map(cellData));
        remaining.forEach((item,i)=>{
          if(item.passwordDraft && lines[i].passwordDraft) lines[i].passwordDraft.value=item.passwordDraft.value;
          if(item.numberDraft && lines[i].numberDraft) lines[i].numberDraft.value=item.numberDraft.value;
        });
        inspectGrid();
      } else {
        if (gridDirty) {notice('請先完成或取消目前的變更，再刪除學生。',true);return;}
        reviewGrid('edit',original.filter(x=>x.id!==r.id),'刪除學生','確認刪除');
      }

    }
  });
  const blockedGrid = () => state.archived || accounts.busy || state.busy || saving || gridDirty || uncertain || !!reviewChange || !el('versions').hidden;
  const blockedPicker=()=>accounts.busy || (state.busy && !state.reading) || saving || gridDirty || uncertain || !!reviewChange || !el('versions').hidden;
  bindToolbar({el, document, state, history, draft, blockedGrid, reviewGrid, clearReview, controls});
  function gridControls() {
    const pending=blockedGrid(), enabled=state.loaded && !state.archived && !importing();
    for(const name of ['replace','toggleForm','history']) el(name).disabled = !enabled || pending || draft();
    el('addRow').disabled=state.archived || (!state.loaded && el('consentBox').hidden) || state.busy || uncertain || !!reviewChange || !el('versions').hidden;
    el('saveGrid').hidden=!gridDirty || !state.loaded || uncertain || !!reviewChange;
    el('saveGrid').disabled=saving || state.busy || composing || lines.some(r=>r.problem);
    el('saveGrid').textContent=multiEdit?'核對貼上內容':'立即儲存';
    el('undoGrid').hidden=(!gridDirty && !uncertain) || !!reviewChange;
    el('undoGrid').disabled=saving || state.busy;
    el('undoGrid').textContent=uncertain?'捨棄草稿並重讀':'取消變更';
    el('confirmChange').disabled=el('cancelChange').disabled=saving || state.busy;
    el('importMode').disabled=state.busy || !state.loaded;
    const lock=state.archived || accounts.busy || (isNew() && saving) || !!reviewChange || !el('versions').hidden || uncertain || state.busy;
    for (const r of lines) {
      r.fields.forEach(field=>field.disabled=lock);
      if(r.numberDraft) r.numberDraft.disabled=lock||saving;
      if(r.numberEditor) r.numberEditor.disabled=(lock||saving)&&!r.numberEditor.batch;
      if(r.passwordDraft) r.passwordDraft.disabled=lock||saving;
      if(r.passwordEditor) r.passwordEditor.readOnly=((lock||saving)&&!r.passwordEditor.batch)||!r.passwordEditor.canEdit;
      if(r.resetButton) r.resetButton.disabled=lock||saving;
      r.remove.disabled = lock || saving || (!r.id && !r.name && !r.seat);
    }
  }
  function clearReview() {
    reviewChange=null;
    el('changeReview').hidden=el('versions').hidden=true;
    el('changes').replaceChildren();
    el('versionList').replaceChildren();
    el('changeHeading').textContent=el('changeSummary').textContent='';
    el('gridWrap').hidden=false;
  }
  function clearGrid() {
    accounts.close();
    ++gridSerial;
    clock.clearTimeout(autosave);
    clearReview();
    original=[]; lines=[]; fourNew=gridDirty=saving=uncertain=multiEdit=composing=false;
    el('gridRows').replaceChildren();
  }
  function renderLines(rows,credentials,accountSnapshot) {
    lines=[];
    el('gridRows').replaceChildren();
    const batch=document.createDocumentFragment();
    for(const row of rows) appendLine(row,batch);
    if (!state.archived) {
      if (!lines.length || lines.at(-1).id || lines.at(-1).seat || lines.at(-1).name) appendLine(undefined,batch);
      while(lines.length<50) appendLine(undefined,batch);
      loadPasswords(credentials,accountSnapshot);
    } else accounts.close();
    el('gridRows').append(batch);
  }
  function loadPasswords(credentials,accountSnapshot) { return accounts.open(state.term,lines,credentials,accountSnapshot); }
  function setGrid(rows,action,credentials,accountSnapshot) {
    clearGrid();
    original=rows.map(cellData);
    history.record(state.term,original,action);
    renderLines(original,credentials,accountSnapshot);
  }
  function completeFour() {
    const saved=lines.filter(r=>r.id);
    return signedIn()&&state.loaded&&!state.archived&&!state.busy&&!accounts.busy&&
      !el('openMarks').hidden&&saved.length>0&&saved.length===original.length&&
      saved.every(r=>r.account&&r.numberEditor&&!r.numberEditor.disabled&&r.passwordEditor&&
        (!r.passwordEditor.canEdit||!r.passwordEditor.readOnly)&&r.resetButton&&!r.resetButton.disabled&&
        r.fields.every(f=>!f.disabled));
  }
  const activeLines=()=>lines.filter(r=>r.id || r.seat.trim() || r.name.trim());
  function inspectGrid() {
    clock.clearTimeout(autosave);
    const rows = activeLines().map(cellData);
    const problems = validateGrid(lines, rows, markSeat);
    gridDirty=keyOf([...rows].sort(byId))!==keyOf([...original].sort(byId));
    if(!gridDirty) multiEdit=false;
    seatReminder(rows);
    el('total').textContent=rows.length+' 人'+(!state.loaded?' · 預覽':'');
    if (problems.length) notice('第 '+problems.slice(0,5).join('、')+' 列需要修正，尚未儲存。',true);
    else if(state.archived) notice('封存班級為唯讀；名冊與成績保留供老師查閱。');
    else if(!state.loaded) notice('本機預覽，尚未儲存。請先完成 Google 授權，取消預覽後重新讀取。',true);
    else if(uncertain) notice('請重新讀取並核對名冊。',true);
    else if(saving) notice('正在儲存，接著會檢查最新輸入…');
    else if(!gridDirty) notice('沒有未儲存的變更。');
    else if(isNew()) notice(el('className').value.trim()?'按「儲存班級」完成首次儲存。':'名冊已貼入，請填班級名稱再儲存。');
    else if(multiEdit) notice('貼上內容會修改已有的學生，請先核對。');
    else if(!composing) {
      notice('待自動儲存…');
      autosave=clock.setTimeout(saveDraft,1200);
    }
    controls();
  }
  function pasteCells(event,start,col) {
    if (state.archived || uncertain || reviewChange || state.busy || accounts.busy) {event.preventDefault();return;}
    const text=event.clipboardData?.getData('text/plain');
    if (text && !text.includes('\t') && text.split(/\r?\n/).some(v=>/^(?=.*[0-9])(?=.*[^0-9])[!-~]{8,64}$/.test(v))) {
      event.preventDefault();
      notice('這一欄可能是密碼或學號，請點選正確欄位。未變更名冊。',true);
      return;
    }
    if (!text || !/[\t\n\r]/.test(text)) return;
    if(start<0) start=lines.length;
    event.preventDefault();
    try {
      if(text.split(/\r?\n/).some(row=>row.split('\t').length>=4)) {pasteFour(text,start,col);return;}
      const parsed = parsePaste(text, col, original.length);
      const data = parsed.data;
      col = parsed.col;
      for (const [i,values] of data.entries()) {
        if (!lines[start+i]) appendLine();
        const r=lines[start+i];
        if (r.id) multiEdit=true;
        values.forEach((value,j)=>{
          r.fields[col+j].value=value;
          r[col+j?'name':'seat']=value;
        });
      }
      if(lines.at(-1).name || lines.at(-1).seat) appendLine();
      inspectGrid();
    } catch(e) {notice(e.message,true);}
  }
  function pasteFour(text,start,col) {
    if(!state.loaded || !signedIn() || el('openMarks').hidden || saving || composing)
      throw Error('請先完成登入、讀取名冊並停止目前編輯。整批未變更。');
    const data=parseFourPaste(text,col), fresh=isNew();
    const current=activeLines();
    if(start>current.length || current.some((r,i)=>r!==lines[i]))
      throw Error('請從既有學生列或緊接的空白列開始貼上。整批未變更。');
    if(!fresh && (gridDirty || current.length!==original.length || current.some(r=>!r.account)))
      throw Error('請先完成目前的變更，並等學號與密碼載入後再貼上。整批未變更。');
    const planned=current.map(r=>({...cellData(r),number:r.id?r.account?.number:r.numberDraft?.value||''}));
    const credentials=[];
    data.forEach(({seat,name,number,password},i)=>{
      const index=start+i, r=lines[index];
      if(r?.id && (!r.account || !r.passwordEditor || r.account.password==='***' ||
          (!r.passwordEditor.canEdit && password)))
        throw Error('貼上範圍包含受保護密碼，請先完成該列重設。整批未變更。');
      planned[index]={...(r?.id?{id:r.id,version:r.version}:{}),seat,name,number};
      credentials.push({index,number,password,previousNumber:r?.account?.number||'',version:r?.account?.version||''});
    });
    validateFourRows(planned);
    if(fresh) {
      for(const [i,{seat,name,number,password}] of data.entries()){
        if(!lines[start+i]) appendLine();
        const r=lines[start+i];
        r.seat=r.fields[0].value=seat;r.name=r.fields[1].value=name;
        r.numberDraft.value=number;r.passwordDraft.value=password;
      }
      if(lines.at(-1).name || lines.at(-1).seat) appendLine();
      fourNew=true;inspectGrid();
      notice('已貼入 '+data.length+' 人、四欄資料。請填班級名稱並儲存班級。');
    } else {
      const rows=planned.map(({number,...row})=>row);
      reviewGrid('edit',rows,'四欄貼上','確認四欄更新',credentials);
    }
  }
  function saveDraft() {
    if(state.archived || !state.loaded || !gridDirty || state.busy || saving || uncertain || composing || reviewChange ||
       lines.some(r=>r.problem) || importing()) return;
    if(accounts.busy) {
      autosave=clock.setTimeout(saveDraft,1200);
      return;
    }
    if(!accounts.ready(lines) || (isNew() && !nameOK())) return;
    const rows=activeLines().map(cellData);
    if(multiEdit) reviewGrid('edit',rows,'貼上並修改原列','確認修改');
    else sendGrid('edit',rows,'自動儲存',true);
  }

  function reviewGrid(mode,rows,action,button,credentials) {
    if(state.archived || !state.loaded || state.busy || saving || uncertain) return;
    clock.clearTimeout(autosave);
    clearReview();
    reviewChange={mode,rows,action,credentials};
    showReview({document, el, notice, original, rows, action, mode, button, credentialCount:credentials?.length||0});
    controls();
    el('changeHeading').focus();
  }
  async function sendGrid(mode,rows,action,editable=false,four) {
    if (state.archived || !signedIn() || !state.loaded || state.busy || saving || uncertain) return;
    clock.clearTimeout(autosave);
    const serial=++gridSerial;
    const sent=activeLines();
    saving=true;
    controls();
    notice('正在儲存並核對名冊…');
    try {
      const fresh=isNew();
      if(fresh && fourNew) {
        four=sent.map((r,index)=>({index,number:r.numberDraft?.value||'',password:r.passwordDraft?.value||'',previousNumber:'',version:''}));
        try {validateFourRows(rows.map((r,i)=>({...r,number:four[i].number})));}
        catch(e){saving=false;notice(e.message,true);controls();return;}
      }
      const result=await (four?service.reviseFour:service.revise)(state.term,{...revision(original, rows, mode),
        ...(four?{credentials:four}:{}),
        ...(fresh?{className:el('className').value.trim()}:{})});
      if(serial!==gridSerial) return;
      saving=false;
      if(nameError(result.error)) {controls();el('className').focus();return;}
      if(result.error==='BUSY') {
        notice('名冊正忙，請稍後再按儲存或確認。',true);
        controls();
        return;
      }
      if(four && ['INVALID','DUPLICATE','PROTECTED','RECOVERY'].includes(result.error)) {
        const messages={INVALID:'四欄格式不符，整批未變更。',DUPLICATE:'座號或學號重複，整批未變更。',PROTECTED:'含受保護密碼，請先逐列重設，整批未變更。',RECOVERY:'先前儲存未確認，請重新讀取並核對整班資料後再提交完整四欄。'};
        clearReview();notice(messages[result.error],true);controls();return;
      }
      if(result.error==='EXPIRED') {
        clearReview();controls();
        notice('這個版本已過期，未變更名冊。',true);
        return;
      }
      if(result.error==='CONSENT') {
        emptyList();showConsent(result.url);controls();notice('請先授權，才能讀取或儲存名冊。',true);return;
      }
      if(result.error || (!fresh && result.term!==state.term) || !Array.isArray(result.students) || (four && result.credentialApplied!==true)) {
        clearReview();
        uncertain=true;
        notice(result.error==='STALE'?'其他視窗已變更名冊。本次未覆蓋，請重新讀取。':
          '無法確認儲存結果，請重新讀取並核對名冊。',true);
        controls();
        return;
      }
      const credentials={passwords:new Map(),numbers:new Map()};
      if(!four && mode==='edit') sent.forEach((line,i)=>{
        if(line.id || (!line.passwordDraft?.value && !line.numberDraft?.value)) return;
        const id=result.boundIds?.[i];
        const student=result.students.find(s=>s.id===id);
        if(!student || student.name!==rows[i]?.name || student.seat!==rows[i]?.seat) throw Error('MISMATCH');
        if(line.passwordDraft?.value) credentials.passwords.set(id,line.passwordDraft.value);
        if(line.numberDraft?.value) credentials.numbers.set(id,line.numberDraft.value);
      });
      if(fresh) {
        fourNew=false;bindClasses(result);history.forget('@new');
        display(result.students,'儲存班級',false,credentials);
      } else if(!editable) display(result.students,action,false,credentials);
      else {
        bindSavedRows(result, rows, sent);
        original=result.students.map(cellData);
        history.record(state.term,original,action);
        display(result.students,action,true,credentials);
        inspectGrid();
        if(gridDirty) return;
      }
      controls();
      notice('已儲存 · 第 '+history.list(state.term).at(-1).number+' 版 · '+original.length+' 人');
    } catch {
      if (serial===gridSerial) clear('連線中斷或登入已失效，請重新登入並核對最後一次儲存。',true);
    }
  }
  el('confirmChange').onclick=()=>{
    if (reviewChange) sendGrid(reviewChange.mode,reviewChange.rows,reviewChange.action,false,reviewChange.credentials);
  };
  el('cancelChange').onclick=()=>{
    if(saving) return;
    clearReview();
    if(gridDirty) inspectGrid();
    else {controls();notice('已取消，名冊未變更。');}
  };
  el('undoGrid').onclick=()=>{
    if (saving || state.busy) return;
    if(uncertain) {rosterAction();return;}
    clock.clearTimeout(autosave);
    fourNew=gridDirty=multiEdit=false;
    renderLines(original);
    seatReminder(original);
    el('total').textContent=state.loaded?original.length+' 人':'';
    notice(state.loaded?'已取消變更。':'請先授權，才能讀取或儲存名冊。',!state.loaded);
    controls();
  };
  el('saveGrid').onclick=saveDraft;
  el('addRow').onclick=()=>{
    if(el('addRow').disabled) return;
    if(!lines.length || lines.at(-1).seat || lines.at(-1).name) appendLine();
    cellFocus(lines.findIndex(r=>!r.id && !r.seat && !r.name),1);
  };
  el('toggleForm').onclick=()=>{
    if(blockedGrid() || draft() || importing() || !state.loaded) return;
    const form=el('formView').hidden;
    el('formView').hidden=!form;
    el('sheet').hidden=form;
    el('toggleForm').textContent=form?'表格模式':'單筆模式';
    notice(form?'一次編輯一位學生。':'表格模式 · 輸入完成後自動儲存。');
  };
  function replaceFromPreview(preview) {
    const keep=new Map(original.filter(r=>r.seat).map(r=>[r.seat,r]));
    const rows=preview.map(({seat,name})=>keep.get(seat)?.name===name?cellData(keep.get(seat)):{seat,name});

    el('sheet').hidden=false;
    el('formView').hidden=true;
    el('toggleForm').textContent='單筆模式';
    reviewGrid('replace',rows,'覆蓋此班名冊','確認覆蓋');
  }
  window.addEventListener('paste',e=>{
    if(state.archived || state.renaming || e.defaultPrevented || el('roster').hidden || !state.loaded || state.busy || uncertain || importing() ||
       reviewChange || !el('versions').hidden || el('sheet').hidden ||
       ['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)) return;
    e.preventDefault();
    notice('請先點選要貼上的儲存格。未新增學生。',true);
  });

  return {
    loadPasswords, completeFour, blockedGrid, blockedPicker, gridControls, cellFocus, clearGrid, setGrid, saveDraft, renderLines, replaceFromPreview,
    get dirty() { return gridDirty; },
    get empty() { return !original.length; },
    get locked() { return saving || uncertain; },
    get invalid() { return composing || lines.some(r => r.problem); },
    lockFields() {
      for (const row of lines) {
        for (const field of row.fields) field.disabled = true;
        if(row.numberDraft) row.numberDraft.disabled=true;
        if(row.numberEditor) row.numberEditor.disabled=true;
        if(row.passwordDraft) row.passwordDraft.disabled=true;
        if(row.passwordEditor) row.passwordEditor.readOnly=true;
        if(row.resetButton) row.resetButton.disabled=true;
        row.remove.disabled = true;
      }
    },
    focusBlank() { if (lines.length) cellFocus(lines.findIndex(r=>!r.id && !r.name && !r.seat),1); }
  };
}
