export function createSession({el, window, clock, api, onClose, onOpen, onLocked, landing = false}) {
  let generation = 0;
  let current = null;
  let timer;
  let warning,expires=0,lastRenew=0,renewing=false,owner='',draft=null;
  let suspendedTicket=null;
  function mark(name,detail) {try {window.performance?.mark(name,{detail});} catch {}}
  function preference(manual) {
    try {
      window.document.cookie='schoolManual=1; Path=/school-support-web/; SameSite=Strict; Secure; Max-Age='+(manual?31536000:0);
      if(manual) window.google?.accounts?.id?.disableAutoSelect?.();
    } catch {}
  }
  function discard() {
    draft=null;el('draft').value='';el('recovery').hidden=true;
  }
  el('discardDraft').onclick=discard;
  function capture() {
    const marks=!el('marks').hidden;
    if(!marks && el('roster').hidden) return;
    const rows=el(marks?'examRows':'gridRows').querySelectorAll?.('tr');
    if(!rows?.length) return;
    const content=Array.from(rows,row=>Array.from(row.cells).slice(0,marks?undefined:2)
      .map(cell=>cell.querySelector('input')?.value??cell.textContent).join('\t'));
    if(marks) content.unshift(Array.from(el('examHeaders').children,c=>c.textContent).join('\t'));
    const title=marks?[el('examClass'),el('sitting')].map(x=>x.selectedOptions?.[0]?.textContent).join(' · '):'班級名冊';
    draft={owner,text:[title,...content].join('\n')};
  }
  function lock() {
    if (!current) return;
    capture();preference(true);
    clear('登入已逾時，請重新登入。',false,true);
  }
  function schedule(ms) {
    expires=Date.now()+ms;
    clock.clearTimeout(timer);clock.clearTimeout(warning);
    el('idleNotice').hidden=true;
    warning=clock.setTimeout(()=>{el('idleNotice').hidden=false;},Math.max(0,ms-60000));
    timer=clock.setTimeout(lock,ms);
  }
  async function active(event) {
    if (!current||!owner||!event.isTrusted) return;
    if (Date.now()>=expires) return lock();
    if (renewing || Date.now()-lastRenew<60000) return;
    const id=generation,start=Date.now();
    renewing=true;
    try {
      const data=await api.renew(current);
      if (id!==generation || data.error==='BUSY') return;
      const ms=data.remainingMs-(Date.now()-start);
      if (!(ms>0)) return lock();
      lastRenew=start;schedule(ms);
    } catch {if(id===generation) lock();}
    finally {if(id===generation) renewing=false;}
  }
  for(const event of ['keydown','pointerdown','input','wheel']) window.addEventListener(event,active);
  window.addEventListener('focus',()=>{if(current && owner && Date.now()>=expires) lock();});

  function notify(text, error = false) {
    el('message').textContent = text;
    el('message').dataset.error = String(error);
  }
  function revoke(ticket) {
    return api.signOut(ticket).then(ok => { if (ok !== true) throw Error(); });
  }
  function clear(text = '', error = false, preserve=false, keepTicket=false) {
    owner='';renewing=false;mark('school-auth-cleared');
    clock.clearTimeout(warning);el('idleNotice').hidden=true;
    el('draft').value='';el('recovery').hidden=true;
    if(!preserve && (current || !text)) discard();
    const ticket = current || suspendedTicket;
    if(!keepTicket) suspendedTicket=null;
    const id = ++generation;
    current = null;
    onClose();
    clock.clearTimeout(timer);
    el('menu').open=false;
    el('staff').hidden = true;
    el('teacher').textContent = el('env').textContent = '';
    el('entry').hidden = el('login').hidden = false;
    el('cancel').hidden = true;
    el('heading').textContent = '教師登入';
    el('kicker').textContent = 'TEACHER SIGN-IN';
    notify(text, error);
    if (text) onLocked?.();
    if (ticket && !keepTicket) revoke(ticket).catch(() => {
      if (id === generation) notify('畫面已鎖定，伺服器未確認登出。請關閉分頁並登出 Google 帳號。', true);
    });
  }
  async function enter(direct=false, credential, restoreTicket=null) {
    if (el('login').hidden || current) return;
    const id = ++generation;
    const started=Date.now();
    mark('school-auth-start');
    el('login').hidden = true;
    el('cancel').hidden = false;
    el('cancel').focus();
    notify('正在確認 Google 帳號與教師權限…');
    timer = clock.setTimeout(() => {preference(true);clear('連線逾時，請重試。', true);}, 30000);
    try {
      const result = restoreTicket ? await api.resume(restoreTicket) : await api.signIn(credential);
      const ticket=restoreTicket || result.ticket;
      if (id !== generation) { if (ticket) revoke(ticket).catch(() => {}); return; }
      current = ticket;
      const data = result.workspace || await api.workspace(ticket);
      if (id !== generation) return;
      if (!data.teacher || !['DEV','QA','SCHOOL'].includes(data.environment) || !(data.remainingMs > 0)) throw Error();
      mark('school-auth-confirmed',{serverSnapshotMs:result.authToSnapshotMs ?? null,
        serverStagesMs:result.startupStagesMs ?? null,credentialVerificationMs:result.credentialVerificationMs ?? null});
      clock.clearTimeout(timer);
      owner=JSON.stringify([data.teacher,data.environment]);
      if(draft?.owner===owner) {
        el('draft').value=draft.text;el('recovery').hidden=false;
      } else discard();
      preference(false);
      const remaining=data.remainingMs-(result.workspace ? Date.now()-started : 0);
      if (!(remaining>0)) throw Error();
      lastRenew=Date.now();schedule(remaining);
      el('env').textContent = data.environment === 'DEV' ? 'Dev · 開發環境' : data.environment==='QA' ? 'QA · 測試環境' : 'School · 校方試用環境';
      el('teacher').textContent = data.teacher;
      el('entry').hidden = true;
      el('staff').hidden = false;
      el('heading').textContent = '教師工作區';
      el('kicker').textContent = 'TEACHER WORKSPACE';
      el('heading').focus();
      notify('');
      el('openMarks').hidden = el('fromRoster').hidden = data.environment !== 'DEV' && data.grades!==true;
      if (direct===true || direct==='marks') onOpen(direct,result.roster,result.catalog);
      return true;
    } catch {
      if (id === generation) {preference(true);clear(restoreTicket ? '' : '無法進入教師端。請確認 Google 帳號已獲授權，或稍後重試。', true);}
      return false;
    }
  }
  el('login').onclick = () => enter();
  el('cancel').onclick = () => { preference(true);clear('已取消登入。'); el('login').focus(); };
  el('logout').onclick = () => { preference(true);clear('已離開教師端。Google 帳號仍保持登入。'); el('login').focus(); };
  async function restore() {
    const ticket=suspendedTicket;
    suspendedTicket=null;
    if(!ticket) return false;
    return (await enter(landing,undefined,ticket))===true;
  }
  window.addEventListener('pagehide', event => {
    const keep=!!event?.persisted && !!current && !!owner && Date.now()<expires;
    if(keep) suspendedTicket=current;
    clear('',false,false,keep);
  });
  window.addEventListener('pageshow', async event => {
    if (!event.persisted) return;
    if(suspendedTicket) {if(!await restore()) onLocked?.();}
    else {clear();onLocked?.();}
  });

  return {clear, enter, restore, ticket: () => current};
}
