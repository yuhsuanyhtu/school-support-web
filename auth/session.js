export function createSession({el, window, clock, api, onClose, onOpen, onLocked}) {
  let generation = 0;
  let current = null;
  let timer;
  function notify(text, error = false) {
    el('message').textContent = text;
    el('message').dataset.error = String(error);
  }
  function revoke(ticket) {
    return api.signOut(ticket).then(ok => { if (ok !== true) throw Error(); });
  }
  function clear(text = '', error = false) {
    const ticket = current;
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
    if (ticket) revoke(ticket).catch(() => {
      if (id === generation) notify('畫面已鎖定，伺服器未確認登出。請關閉分頁並登出 Google 帳號。', true);
    });
  }
  async function enter(direct=false, credential) {
    if (el('login').hidden || current) return;
    const id = ++generation;
    el('login').hidden = true;
    el('cancel').hidden = false;
    el('cancel').focus();
    notify('正在確認 Google 帳號與教師權限…');
    timer = clock.setTimeout(() => clear('連線逾時，請重試。', true), 30000);
    try {
      const { ticket } = await api.signIn(credential);
      if (id !== generation) { if (ticket) revoke(ticket).catch(() => {}); return; }
      current = ticket;
      const data = await api.workspace(ticket);
      if (id !== generation) return;
      if (!data.teacher || !['DEV','SCHOOL'].includes(data.environment) || !(data.remainingMs > 0)) throw Error();
      clock.clearTimeout(timer);
      timer = clock.setTimeout(() => clear('登入已逾時，請重新登入。'), data.remainingMs);
      el('env').textContent = data.environment === 'DEV' ? 'Dev · 開發環境' : 'School · 校方試用環境';
      el('teacher').textContent = data.teacher;
      el('entry').hidden = true;
      el('staff').hidden = false;
      el('heading').textContent = '教師工作區';
      el('kicker').textContent = 'TEACHER WORKSPACE';
      el('heading').focus();
      notify('');
      el('studentAccounts').hidden = el('openMarks').hidden = el('fromRoster').hidden = data.environment !== 'DEV';
      if (direct===true || direct==='marks') onOpen(direct);
    } catch {
      if (id === generation) clear('無法進入教師端。請確認 Google 帳號已獲授權，或稍後重試。', true);
    }
  }
  el('login').onclick = () => enter();
  el('cancel').onclick = () => { clear('已取消登入。'); el('login').focus(); };
  el('logout').onclick = () => { clear('已離開教師端。Google 帳號仍保持登入。'); el('login').focus(); };
  window.addEventListener('pagehide', () => clear());
  window.addEventListener('pageshow', event => { if (event.persisted) clear(); });

  return {clear, enter, ticket: () => current};
}
