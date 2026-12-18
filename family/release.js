// Release only the selected assessment as reviewed. Never expose a draft automatically.
export function mountRelease({el,api,signedIn}) {
  const dialog=el('releaseDialog'), action=el('releaseChange'), message=el('releaseInfo');
  let serial=0, base=null, state=null;
  function close() {
    ++serial;state=base=null;
    el('releaseTitle').textContent=message.textContent='';
    if (dialog.open) dialog.close();
  }
  async function send(op) {
    if (!base || !signedIn() || !dialog.open) return;
    const request=++serial;
    action.disabled=true;
    message.textContent=op==='status'?'正在確認開放狀態…':'正在更新…';
    try {
      const command={op,exam:base.revision};
      if (op!=='status') command.revision=state.revision;
      const data=await api.release(base.classId,base.sitting,command);
      if (request!==serial || !signedIn() || !dialog.open) return;
      if (data.error==='INVALID') {
        message.textContent='請先填入有效成績再開放。';return;
      }
      if (data.error) throw Error();
      state=data;
      const filled=base.students.filter(p=>p.marks.some(Boolean)).length;
      message.textContent=state.released?'已開放。每位學生和家長只能查到該生的成績。':
        (state.changed?'名冊或分數已變更，請核對後重新開放。':'尚未開放。')+
        (filled?'已有 '+filled+' / '+base.students.length+' 人登分。':'請先填入成績。');
      action.textContent=state.released?'停止開放':'開放本次成績';
      action.disabled=!filled && !state.released;
    } catch {
      if (request===serial) message.textContent='無法確認狀態，請關閉並重新讀取分數。';
    }
  }
  action.onclick=()=>send(state?.released?'withdraw':'release');
  el('releaseClose').onclick=close;
  dialog.oncancel=e=>{e.preventDefault();close();};
  return {close,open(data){
    if (!data || !signedIn()) return;
    base=data;
    el('releaseTitle').textContent=data.classes.find(c=>c.id===data.classId).name+' · '+el('sitting').selectedOptions[0].textContent;
    action.textContent='開放本次成績';
    dialog.showModal();
    return send('status');
  }};
}
