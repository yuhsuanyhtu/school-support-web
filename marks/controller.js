import {mountReport} from './report.js?v=01110';
import {mountSubjects} from './subjects.js?v=01110';
import {validMark,readableMark,scoreHint} from './rules.js';
import {mountRelease} from '../family/release.js?v=01110';
import {assessmentControls} from './assessments.js?v=01110';
import {markGrid} from './grid.js?v=01110';

export function mountMarks({el,document,window,clock,api,signedIn,clear,openRoster}) {
  let serial=0, timer, base, busy=false, blocked=false, dirty=false;
  function notice(text,error=false) {
    el('examStatus').textContent=text;
    el('examStatus').dataset.error=String(error);
  }
  const report=mountReport({document,el,api,signedIn});
  const subjects=mountSubjects({document,el,api,signedIn,show});
  el('reportOpen').onclick=()=>{if (!el('reportOpen').disabled) return report.open(base);};
  el('subjectsOpen').onclick=()=>{if (!el('subjectsOpen').disabled) subjects.open(base);};
  const release=mountRelease({el,api,signedIn});
  el('releaseExam').onclick=()=>{if (!el('releaseExam').disabled) return release.open(base);};
  let pending=null;
  function review(message,button,apply) {
    if (blocked || pending) return;
    pending=apply;
    el('examPrompt').textContent=message;
    el('examApply').textContent=button;
    el('examReview').hidden=false;
    grid.lock(true);
    controls();
    el('examCancel').focus();
  }
  function dismiss() {
    pending=null;
    el('examReview').hidden=true;
    el('examPrompt').textContent='';
    grid.lock(blocked);
    controls();
  }
  el('examApply').onclick=()=>{
    const apply=pending;
    dismiss();
    if (signedIn() && !blocked) apply?.();
  };
  el('examCancel').onclick=dismiss;
  const grid=markGrid({el,document,review,changed,notice});
  let creating=false;
  const catalog=assessmentControls({el,document,submit:create,toggle(active) {
    creating=active;
    grid.lock(active || blocked);
    controls();
  }});
  function controls() {
    for (const name of ['examClass','sitting','examBack','examRoster','examReload']) {
      el(name).disabled=creating || !!pending || busy || (dirty && !blocked);
    }
    el('examNew').disabled=creating || !base?.students.length || blocked || !!pending || busy || dirty;
    el('reportOpen').disabled=el('subjectsOpen').disabled=el('examNew').disabled || !base?.plan || !['E1','E2'].includes(base?.sitting);
    el('releaseExam').disabled=el('examNew').disabled || ['C1','C2'].includes(base?.sitting);
    el('examUndo').hidden=!dirty || blocked || busy || !!pending;
    el('examLogout').disabled=!!pending;
    el('examClass').disabled ||= !base;
    el('sitting').disabled ||= !base;
  }
  function reset() {
    ++serial;
    clock.clearTimeout(timer);
    base=null; dirty=blocked=busy=creating=false;
    report.close(); subjects.close(); release.close(); catalog.close(); catalog.setOptions();
    grid.reset();
    dismiss();
    el('examClass').replaceChildren();
    el('examClass').value='';
    el('examCount').textContent='';
    el('examEmpty').hidden=true;
    el('examScroll').hidden=true;
    el('marks').hidden=true;
    notice('');
  }
  function fail(code) {
    busy=creating=false; blocked=true;
    catalog.close();
    dismiss();
    const text={
      BUSY:'資料正在更新，請重新讀取後再試。',
      STALE:'名冊或分數已在其他視窗更新。未覆蓋，請重新讀取。',
      INVALID:'未儲存，請核對資料後重新讀取。',
      ARCHIVED:'封存班級為唯讀，不能修改分數。'
    }[code] || '無法確認儲存結果，請重新讀取核對。';
    notice(text,true);
    controls();
  }
  function matches(data,id,sitting) {
    if (!data || !Array.isArray(data.assessments)) return false;
    const entry=data.assessments.find(a=>a.id===sitting);
    if (!entry && !['E1','E2','C1','C2'].includes(sitting)) return false;
    const width=entry ? (entry.subject==='all'?7:1) : (data.plan?.items.length||7);
    return (id==='@open'||id===data.classId) && data.sitting===sitting &&
      data.classes.some(c=>c.id===data.classId) && data.subjects.length===width &&
      data.students.every(st=>st.marks.length===width && st.marks.every(readableMark)) && data.revision;
  }
  function show(data) {
    base=data;
    el('examClass').replaceChildren();
    for (const item of data.classes) {
      const option=document.createElement('option');
      option.value=item.id; option.textContent=item.archived?'封存 · '+item.name:item.name;
      el('examClass').append(option);
    }
    el('examClass').value=data.classId;
    catalog.setOptions(data.assessments,data.sitting,data.availableSubjects);
    blocked=!!data.archived;
    grid.render(data);
    grid.lock(blocked);
    el('examEmpty').hidden=!!data.students.length;
    el('examScroll').hidden=!data.students.length;
    busy=false; controls();
    if(blocked) notice('封存班級為唯讀；可查閱名冊與成績。');
    else changed();
  }
  async function create(details) {
    if (!creating || !base || busy || blocked || dirty || !signedIn()) return;
    const request=++serial;
    busy=true; controls(); notice('正在建立考試…');
    try {
      const data=await api.create(base.classId,details);
      if (request!==serial) return;
      if (['DUPLICATE','INVALID','BUSY'].includes(data.error)) {
        busy=false; controls(); notice('');
        return catalog.warn({
          DUPLICATE:'這個班已有同名考試，請換個名稱或取消後選取原考試。',
          INVALID:'請確認考試名稱與科目。',
          BUSY:'資料正在更新，請稍後再試。'
        }[data.error]);
      }
      if (data.error || !data.sitting?.startsWith('q-') || !matches(data,base.classId,data.sitting)) return fail(data.error);
      creating=false; catalog.close();
      show(data);
      grid.focusFirst();
    } catch {
      if (request===serial) clear('無法確認是否已建立，請重新登入核對考試清單。',true);
    }
  }
  async function load(id,sitting) {
    const request=++serial;
    clock.clearTimeout(timer);
    grid.reset(); base=null;
    el('examCount').textContent='';
    el('examScroll').hidden=el('examEmpty').hidden=true;
    busy=true; dirty=blocked=false; controls();
    notice('正在讀取班級與分數…');
    try {
      const data=await api.load(id,sitting);
      if (request!==serial) return;
      if (data.error==='EMPTY') {
        busy=false; controls();
        el('examEmpty').hidden=false;
        notice(''); return;
      }
      if (data.error || !matches(data,id,sitting)) return fail(data.error);
      show(data);
    } catch {
      if (request===serial) clear('連線中斷或登入已失效，請重新登入。',true);
    }
  }
  function evaluate() {
    const rows=grid.read();
    let invalid=false;
    const changedRows=rows.filter(({marks},i)=>{
      let edited=false;
      marks.forEach((value,c)=>{
        if (value===base.students[i].marks[c]) return;
        edited=true;
        if (!validMark(value)) invalid=true;
      });
      return edited;
    });
    const complete=rows.filter(({marks})=>marks.every(x=>x!=='' && validMark(x))).length;
    el('examCount').textContent=complete+' / '+rows.length+' 人已填齊';
    dirty=changedRows.length>0;
    return {changes:changedRows,invalid};
  }
  function changed() {
    clock.clearTimeout(timer);
    if (!base || blocked) return;
    const {invalid}=evaluate();
    controls();
    if (invalid) return notice('未儲存，請更正紅框欄位。'+scoreHint,true);
    if (busy) return;
    if (!dirty && base.students.some(row=>!row.marks.every(validMark))) {
      return notice('紅框內有不符合新規則的舊分數，已保留原值。'+scoreHint,true);
    }
    if (!dirty) return notice('已開啟自動儲存');
    notice('等待儲存…');
    timer=clock.setTimeout(save,950);
  }
  async function save() {
    if (!base || busy || blocked || !signedIn()) return;
    const {changes,invalid}=evaluate();
    if (invalid || !changes.length) return changed();
    const request=++serial;
    busy=true; controls(); notice('正在儲存…');
    try {
      const result=await api.save(base.classId,base.sitting,{revision:base.revision,changes});
      if (request!==serial) return;
      if (result.error || !matches(result,base.classId,base.sitting) ||
          result.students.length!==base.students.length ||
          result.students.some((s,i)=>s.id!==base.students[i].id)) return fail(result.error);
      base=result;
      busy=false;
      changed();
      if (!dirty) notice('已儲存');
    } catch {
      if (request===serial) clear('儲存結果尚未確認，請重新登入核對分數。',true);
    }
  }
  function open(id='@open') {
    if (!signedIn() || el('openMarks').hidden) return;
    reset();
    el('home').hidden=true; el('marks').hidden=false;
    el('examHeading').focus();
    return load(id,'E1');
  }
  el('openMarks').onclick=()=>open();
  el('examClass').onchange=()=>{
    const selected=el('sitting').value;
    const sitting=['E2','C1','C2'].includes(selected)?selected:'E1';
    catalog.setOptions([],sitting);
    return load(el('examClass').value,sitting);
  };
  el('sitting').onchange=()=>load(el('examClass').value,el('sitting').value);
  el('examReload').onclick=()=>load(el('examClass').value || '@open',el('sitting').value);
  el('examUndo').onclick=()=>{grid.render(base);changed();};
  el('examBack').onclick=()=>{reset();el('home').hidden=false;el('openMarks').focus();};
  el('examRoster').onclick=()=>{const id=base?.classId; reset(); openRoster(id);};
  el('examLogout').onclick=()=>{
    if (dirty) return review('仍有分數尚未確認儲存，確定登出？','確認登出',()=>el('logout').onclick());
    el('logout').onclick();
  };
  window.addEventListener('beforeunload',e=>{
    if (dirty || (base && busy)) {e.preventDefault();e.returnValue=true;}
  });
  return {open,reset};
}
