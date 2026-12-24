import {mountAccounts} from '../family/accounts.js?v=01110';
import {createGrid} from '../grid/controller.js?v=01110';
import {createHistory} from '../grid/history.js';
import {createImports} from '../imports/controller.js';
import {createEditor} from './single.js?v=01110';
import {createClasses} from './classes.js?v=01110';

export function mountRoster({el, document, window, clock, service, signedIn, clear, openMarks}) {
  const state = {
    term: '', busy: false, reading:false, loaded: false, editing: null, renaming: false, archived: false,
    currentSeats: new Set(), rosterRequest: 0
  };
  const accounts=mountAccounts({el,document,window,clock,api:service,signedIn,controls});
  const history = createHistory();
  const notice = (text, error = false) => {
    el('rosterNotice').textContent = text;
    el('rosterNotice').dataset.error = String(error);
  };
  const isNew=()=>state.term==='@new';
  function seatReminder(rows) {
    const n=rows.filter(r=>r.name.trim() && !r.seat.trim()).length;
    el('missingSeats').hidden=n===0;
    el('missingSeats').textContent=n?n+' 人待補座號':'';
  }
  const importing = () => !el('importer').hidden;

  const draft = () => editor.draft();
  const grid = createGrid({
    accounts, el, document, window, clock, state, history, service, notice, controls, draft,
    importing, isNew, signedIn, clear, seatReminder, rosterAction, display, emptyList,
    nameOK: () => classes.nameOK(),
    nameError: code => classes.nameError(code),
    bindClasses: data => classes.bindClasses(data),
    showConsent
  });
  const classes = createClasses({
    state, el, document, window, grid, service, isNew, importing, draft, notice, controls,
    rosterAction, clear, emptyList, display
  });
  const editor = createEditor({
    el, document, state, grid, controls, notice, classTitle: classes.classTitle, rosterAction
  });
  const imports = createImports({
    el, document, state, grid, signedIn, draft, controls, notice, importing,
    classTitle: classes.classTitle, rosterAction
  });
  function clearConsent() {
    el('consentBox').hidden = el('authorize').hidden = true;
    el('authorize').removeAttribute('href');
  }
  function showConsent(url) {
    clearConsent();
    el('consentBox').hidden = false;
    grid.renderLines([]);
    if (typeof url === 'string' && /^https:\/\/(accounts|script)\.google\.com\//.test(url)) {
      el('authorize').href = url;
      el('authorize').hidden = false;
    }
  }
  function controls() {
    grid.gridControls();
    for (const field of ['seat','studentName','save','discard']) el(field).disabled = grid.blockedGrid() || !state.loaded || importing();
    for (const field of ['refresh','back']) el(field).disabled = grid.blockedGrid() || draft() || importing();
    el('bulk').disabled = grid.blockedGrid() || draft() || importing() || (!state.loaded && el('consentBox').hidden);
    el('directFile').disabled=el('bulk').disabled;
    el('applyBatch').disabled = !imports.canImport();
    el('pasteText').disabled = el('switchInput').disabled = el('upload').disabled = el('cancelBatch').disabled = state.busy;
    classes.classControls();
    el('fromRoster').disabled=el('back').disabled || !state.loaded || isNew();

  }
  function emptyList() {
    state.loaded = false;
    grid.clearGrid();
    el('sheet').hidden=false;
    el('formView').hidden=true;
    el('toggleForm').textContent='單筆模式';
    state.currentSeats.clear();
    clearConsent();
    imports.dismissImport();
    el('students').replaceChildren();
    el('listHeading').textContent = '學生名單';
    el('total').textContent = '';
    seatReminder([]);
    el('empty').hidden = true;
  }
  function closeRoster() {
    accounts.close();
    service.invalidate?.();
    ++state.rosterRequest;
    state.term = '';
    state.archived=false;
    classes.reset();
    state.busy = state.reading = false;
    emptyList();
    editor.resetEditor();
    notice('');
    el('rosterEnv').textContent = '';
    el('roster').hidden = true;
    el('home').hidden = false;
  }
  function display(rows,action='重新讀取',retain=false,credentials,accountSnapshot) {
    if(!retain) grid.setGrid(rows,action,credentials,accountSnapshot);
    else grid.loadPasswords(credentials,accountSnapshot);
    state.currentSeats = new Set(rows.map(r=>r.seat));
    seatReminder(rows);
    editor.displayStudents(rows);
  }
  async function rosterAction(input,snapshot,catalogReady=false) {
    if ((state.busy && (!state.reading || input)) || !signedIn() || state.renaming) return;
    if (input && isNew() && !classes.nameOK()) return;
    if (!input) {
      emptyList();
      if(!state.term) state.term='@open';
    }
    const batch = Array.isArray(input);
    if (batch) imports.fileMessage('正在儲存並核對匯入結果…');
    const serial = ++state.rosterRequest;
    let pickerMarked=false;
    const pickerAlreadyUsable=!el('classPicker').hidden&&!el('classPicker').disabled&&el('classPicker').value===state.term;
    state.busy = true;
    state.reading=!input;
    controls();
    notice(input ? '正在儲存…' : '正在讀取名冊…');
    if(!input) {try {window.performance?.mark('school-roster-read-start');} catch {}}
    // Login already returned the latest authorized class directory; no roster/grid read
    // may block selecting a real class. Edits stay disabled until its fresh roster arrives.
    if(catalogReady&&!el('classPicker').hidden&&!el('classPicker').disabled) {
      try {window.performance?.mark('school-selector-ready');pickerMarked=true;} catch {}
    }
    try {
      const fresh=input && isNew();
      const result = fresh ? await service.revise(state.term,{mode:'edit',className:el('className').value.trim(),
                              base:[],remove:[],rows:batch?input:[input]})
                   : input ? await (batch ? service.append(state.term,input) : service.save(state.term,input))
                           : snapshot !== undefined ? snapshot : await service.load(state.term);
      if (serial !== state.rosterRequest) return;
      if (result.error) {
        if(classes.nameError(result.error)) { if(batch) imports.fileMessage('請修改班級名稱後再確認。',true);return; }
        const errors = {
          CONSENT: '請先授權，才能讀取或儲存名冊。',
          DUPLICATE: '這個座號已有人使用，請換一個座號。原名冊未變更。',
          INVALID: '請輸入正整數座號和有效姓名。',
          BUSY: '名冊正忙，請稍後再試。',
          STALE: '資料已變更。請重新讀取後再編輯。',
          ARCHIVED: '封存班級為唯讀，不能修改名冊。',
          STORAGE: '無法確認名冊內容。請重新讀取並核對結果後再操作。'
        };
        if (batch && result.error === 'DUPLICATE') {
          imports.markConflicts(result.conflicts);
          return;
        }
        if (batch && result.error === 'BUSY') { imports.fileMessage(errors.BUSY,true); return; }
        if (batch || ['STALE','STORAGE','CONSENT'].includes(result.error)) {
          emptyList();
          editor.resetEditor();
        }
        if(!input&&result.error==='STALE'){
          // The selected class may have been retired by another device. Hide the
          // stale directory and let Refresh get the current authorized one.
          classes.reset();
          state.term='@open';
          service.invalidate?.();
        }
        if (result.error==='CONSENT') showConsent(result.url);
        notice(errors[result.error] || errors.STORAGE, true);
        return;
      }
      if ((state.term!=='@open' && !fresh && result.term!==state.term) || !Array.isArray(result.students)) throw Error();
      if(!input || fresh) classes.bindClasses(result);
      // The real class catalog is available independently of expensive grid construction.
      // The picker remains clickable during reads, but edits remain locked until the selected data arrives.
      if(!input&&!pickerMarked) {
        controls();
        if (!el('classPicker').hidden && !el('classPicker').disabled) {
          try {window.performance?.mark('school-selector-ready');pickerMarked=true;} catch {}
          if(!pickerAlreadyUsable && typeof window.requestAnimationFrame==='function') {
            await new Promise(resolve=>window.requestAnimationFrame(()=>clock.setTimeout(resolve,0)));
            if(serial!==state.rosterRequest || !signedIn()) return;
          }
        }
      }
      if(fresh) history.forget('@new');
      imports.dismissImport();
      clearConsent();
      state.loaded = true;
      display(result.students,batch?'批次匯入':input?'單筆儲存':'重新讀取',false,undefined,result.accountSnapshot);
      editor.resetEditor();
      if(!input) {try {window.performance?.mark('school-roster-rendered');} catch {}}
      notice(batch ? '已匯入 ' + input.length + ' 人。' : input ? '已儲存。' : isNew()?'貼上名冊後，輸入班名並儲存。':state.archived?'封存班級為唯讀；名冊與成績保留供查閱。':'已開啟自動儲存');
    } catch {
      if (serial === state.rosterRequest) clear('連線中斷或登入已失效。請重新登入並核對名冊。', true);
    } finally {
      if (serial === state.rosterRequest) {
        state.busy = state.reading = false;
        controls();
        if(!input&&grid.completeFour()) {
          try {window.performance?.mark('school-four-ready');} catch {}
        }
        if(!pickerMarked && !input && state.loaded && !el('classPicker').hidden && !el('classPicker').disabled) {
          try {window.performance?.mark('school-selector-ready');} catch {}
        }
        if (input && state.loaded && !importing() && !el('formView').hidden) el('studentName').focus();
        if (!input && state.loaded && grid.empty && el('formView').hidden) grid.cellFocus(0,1);
      }
    }
  }
  function open(id='@open',snapshot,catalog) {
    if (!signedIn() || el('staff').hidden) return;
    el('home').hidden = true;
    el('roster').hidden = false;
    el('rosterEnv').textContent = ' · ' + el('env').textContent;
    state.term=id;
    el('rosterHeading').focus();
    if(catalog!==undefined) {
      if(catalog?.error){rosterAction(undefined,catalog);return;}
      try {classes.bindClasses(catalog);}
      catch {clear('無法核對登入後的班級清單，請重新登入。',true);return;}
      rosterAction(undefined,undefined,true);
    } else rosterAction(undefined,snapshot);
  };
  el('openRoster').onclick = () => open();
  el('fromRoster').onclick = () => {
    if (el('fromRoster').disabled) return;
    const id=state.term;
    closeRoster();
    openMarks(id);
  };
  el('back').onclick = () => { closeRoster(); el('openRoster').focus(); };
  el('exit').onclick = el('logout').onclick;
  el('refresh').onclick=()=>rosterAction();
  el('menuPanel').onclick=()=>{el('menu').open=false;};
  el('roster').onclick=e=>{if (!el('menu').contains(e.target)) el('menu').open=false;};
  el('roster').onkeydown=e=>{if(e.key==='Escape') el('menu').open=false;};

  return {
    open,
    reset() { history.clear(); closeRoster(); }
  };
}
