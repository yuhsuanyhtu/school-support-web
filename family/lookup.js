import {renderResults} from './results.js?v=090';

// One authenticated read. Switching exams never requests student identifiers.
export function mountLookup({document,window,lookup}) {
  const el=id=>document.getElementById(id);
  const account=el('account'), password=el('password'), submit=el('submit');
  let generation=0, timer;
  function obscure() {
    password.type='password';
    el('reveal').textContent='顯示';
    el('reveal').setAttribute('aria-label','顯示密碼');
    el('reveal').setAttribute('aria-pressed','false');
  }
  function status(text,error=false) {
    el('feedback').textContent=text;
    el('feedback').dataset.error=String(error);
  }
  function busy(state) {
    account.disabled=password.disabled=submit.disabled=el('reveal').disabled=state;
    submit.textContent=state ? '查詢中…' : '登入查詢　→';
  }
  function reset(message='') {
    ++generation;window.clearTimeout(timer);
    account.value=password.value='';
    obscure(); busy(false);
    el('exam').onchange=null;
    el('exam').replaceChildren();el('rows').replaceChildren();
    el('classInfo').textContent=el('resultHeading').textContent='';
    el('results').hidden=el('signOut').hidden=true;
    el('welcome').hidden=el('teacherLink').hidden=false;
    status(message);
  }
  el('signOut').onclick=()=>{reset('已登出。');el('title').focus();};
  el('reveal').onclick=()=>{
    if (password.type==='text') return obscure();
    password.type='text';
    el('reveal').textContent='隱藏';
    el('reveal').setAttribute('aria-label','隱藏密碼');
    el('reveal').setAttribute('aria-pressed','true');
  };
  el('lookup').onsubmit=async event=>{
    event.preventDefault();
    if (submit.disabled || el('welcome').hidden) return;
    const user=account.value.trim().toUpperCase(), secret=password.value.trim();
    if (!user || !secret) return status('請填寫學生帳號和密碼。',true);
    const request=++generation;
    obscure();password.value='';busy(true);status('正在查詢…');
    try {
      const data=await lookup(user,secret);
      if (request!==generation) return;
      if (!data || data.error || !Array.isArray(data.exams)) throw Error();
      renderResults({document,el,data});
      account.value='';
      status('');
      el('welcome').hidden=el('teacherLink').hidden=true;
      el('results').hidden=el('signOut').hidden=false;
      el('resultHeading').focus();
      timer=window.setTimeout(()=>reset('查詢時間已到，請重新登入。'),300000);
    } catch {
      if (request!==generation) return;
      reset();
      account.value=user;
      status('無法登入。請確認學生帳號與密碼，或稍後再試。',true);
      password.focus();
    }
  };
  window.addEventListener('pagehide',()=>reset());
  window.addEventListener('pageshow',e=>{if(e.persisted)reset();});
  reset();
}
