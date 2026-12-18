import {readRosterFile} from './files.js?v=ecdad57';
import {pastedRows} from './delimited.js?v=ecdad57';
import {rosterPreview} from './validate.js?v=ecdad57';

export function createImports({el, document, state, grid, signedIn, draft, controls, notice,
  importing, classTitle, rosterAction}) {
  let preview = [], fileSerial = 0;
  const fileMessage = (message, error=false) => {
    el('fileStatus').textContent = message;
    el('fileStatus').dataset.error = String(error);
  };
  function resetFile() {
    ++fileSerial;
    preview = [];
    el('previewRows').replaceChildren();
    el('review').hidden = true;
    el('applyBatch').disabled = true;
    el('applyBatch').textContent = '確認匯入';
    fileMessage('');
  }
  function inputMode(paste) {
    resetFile();
    el('upload').value = el('pasteText').value = '';
    el('filePanel').hidden = paste;
    el('pastePanel').hidden = !paste;
    el('switchInput').textContent = paste ? '改用檔案上傳' : '或從試算表貼上名冊';
  }
  el('switchInput').onclick = () => {
    if (!signedIn() || !importing() || state.busy) return;
    const paste = el('pastePanel').hidden;
    inputMode(paste);
    el(paste?'pasteText':'upload').focus();
  };
  el('pasteText').oninput = () => {
    if (!signedIn() || !importing() || state.busy || el('pastePanel').hidden) return;
    resetFile();
    const text = el('pasteText').value;
    if (!text.trim()) return;
    try {
      preview = rosterPreview(pastedRows(text),compareSeats());
      previewTable('試算表');
    } catch (error) { fileMessage(error.message,true); }
  };
  const replacing=()=>el('importMode').value==='replace';
  const compareSeats=()=>replacing()?new Set():state.currentSeats;
  function setImportMode(mode) {
    el('importMode').value=mode;
    el('importHelp').textContent=replacing()?
      '覆蓋這個班級的整份名冊。只有已填座號和姓名都吻合的學生會沿用原身分。確認前請核對增減名單。':
      '第一列請填「姓名」，「座號」可選填。只新增學生，不會覆蓋原名冊。';
  }
  el('importMode').onchange=()=>{
    if(state.busy || !state.loaded) return;
    setImportMode(el('importMode').value);
    if(el('pastePanel').hidden) el('upload').onchange();
    else el('pasteText').oninput();
  };
  el('replace').onclick=()=>{
    if (!state.loaded || grid.blockedGrid() || draft()) return;
    el('bulk').onclick();
    setImportMode('replace');
    inputMode(true);
    el('pasteText').focus();
  };
  function dismissImport() {
    setImportMode('add');
    inputMode(false);
    el('importer').hidden = true;
    el('single').hidden = false;
  }
  function canImport() {
    return state.loaded && !state.busy && preview.length>0 && !preview.some(row=>row.error);
  }
  function previewTable(source) {
    const tbody = el('previewRows');
    tbody.replaceChildren();
    for (const item of preview) {
      const tr = document.createElement('tr');
      if (item.error) tr.className = 'fail';
      else if(!item.seat) tr.className='missingSeat';
      for(const value of [item.line,item.seat||'待補',item.name||'—',item.error || (state.loaded?(replacing()?'待核對差異':'可新增'):'待核對')]) {
        const td = document.createElement('td');
        td.textContent = String(value);
        tr.append(td);
      }
      tbody.append(tr);
    }
    const count = preview.filter(r=>r.error).length;
    const summary = source + ' · 共 ' + preview.length + ' 人';
    fileMessage(summary + (count ? '，有 ' + count + ' 列需要修正。' :
      state.loaded ? (replacing()?'，下一步核對增減名單。':'，確認後將新增至此班。') : '，請先授權並重新讀取名冊，再核對。'), !!count || !state.loaded);
    el('review').hidden = false;
    el('applyBatch').textContent = count || !state.loaded ? '確認匯入' : replacing()?'核對覆蓋內容':'確認匯入 ' + preview.length + ' 人';
    controls();
  }
  el('template').href = 'data:text/csv;charset=utf-8,' + encodeURIComponent('\uFEFF座號,姓名\r\n');
  el('bulk').onclick = () => {
    if (!signedIn() || !state.term || grid.blockedGrid() || draft() || state.renaming) return;
    dismissImport();
    el('single').hidden = true;
    el('importer').hidden = false;
    el('importTitle').textContent='批次匯入 · '+classTitle();
    controls();
    el('importTitle').focus();
  };
  el('cancelBatch').onclick = () => {
    if (state.busy) return;
    dismissImport();
    controls();
    grid.focusBlank();
  };
  el('upload').onchange = async () => {
    if (!signedIn() || !importing() || state.busy || el('filePanel').hidden) return;
    resetFile();
    const file = el('upload').files[0];
    return previewFile(file);
  };
  async function previewFile(file) {
    if (!file) return;
    const serial = fileSerial;
    fileMessage('正在檢查名冊…');
    try {
      const {rows,source} = await readRosterFile(file);
      if (serial !== fileSerial) return;
      preview = rosterPreview(rows,compareSeats());
      previewTable(source);
    } catch (error) {
      if (serial !== fileSerial) return;
      fileMessage(/[\u4e00-\u9fff]/.test(error.message) ? error.message : '無法讀取，請另存成 .xlsx 或 UTF-8 CSV。',true);
      el('upload').value = '';
    }
  };
  el('applyBatch').onclick = () => {
    if (!importing() || !canImport()) return;
    if (replacing()) {
      const rows = preview;
      dismissImport();
      grid.replaceFromPreview(rows);
    }
    else rosterAction(preview.map(({seat,name})=>({seat,name})));
  };
  async function directUpload(file) {
    if(!file || el('directFile').disabled) return;
    el('bulk').onclick();
    if(importing()) await previewFile(file);
  }
  el('directFile').onchange=()=>{
    const file=el('directFile').files[0];
    el('directFile').value='';
    return directUpload(file);
  };
  el('roster').ondragover=e=>{e.preventDefault();el('roster').dataset.drag='true';};
  el('roster').ondragleave=()=>{el('roster').dataset.drag='false';};
  el('roster').ondrop=e=>{
    e.preventDefault();
    el('roster').dataset.drag='false';
    if (el('directFile').disabled) {notice('請先完成目前的變更。',true);return;}
    if(e.dataTransfer.files.length!==1) {notice('一次請拖入一份名冊。',true);return;}
    directUpload(e.dataTransfer.files[0]);
  };
  function markConflicts(seats) {
    const conflicts = new Set(seats);
    for (const row of preview) if (conflicts.has(row.seat)) row.error = '名冊已有此座號';
    previewTable('名冊已變更，請取消並重新讀取');
  }

  return {dismissImport, fileMessage, canImport, markConflicts};
}
