// Teacher-only. Credentials exist on screen only for this issuance.
export function mountAccounts({el,document,window,api,signedIn,clock}) {
  const dialog=el('accountDialog'), list=el('accountRows'), cards=el('cards');
  let serial=0, version='', term='', timer, action=null;
  function clear() {
    ++serial;clock.clearTimeout(timer);
    list.replaceChildren();cards.replaceChildren();
    version=term='';action=null;
    el('accountClass').textContent=el('accountNotice').textContent=el('accountQuestion').textContent='';
    el('accountReview').hidden=el('issued').hidden=el('accountTools').hidden=true;
  }
  function close() {
    clear();
    if (dialog.open) dialog.close();
  }
  function notice(message) {el('accountNotice').textContent=message;}
  function button(label,click) {
    const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=click;return b;
  }
  function review(question,confirm) {
    action=confirm;
    el('accountTools').hidden=true;
    el('accountReview').hidden=false;
    el('accountQuestion').textContent=question;
    el('cancelAccount').focus();
  }
  function identify(person) {return (person.seat?person.seat.padStart(2,'0')+' 號':'未填座號')+'　'+person.name;}
  function render(data) {
    version=data.revision;
    el('accountClass').textContent=data.className;
    const missing=data.people.filter(x=>!x.version).length;
    el('issueMissing').textContent='建立尚未發放的帳密（'+missing+' 人）';
    el('issueMissing').disabled=!missing;
    for (const p of data.people) {
      const row=document.createElement('div'), name=document.createElement('strong'), login=document.createElement('span');
      name.textContent=identify(p);
      login.textContent=p.enabled?p.login:p.version?'已停用':'未建立';
      const issue=()=>send('issue',p.id);
      const reset=button(p.enabled?'重設密碼':p.version?'重新啟用':'建立帳密',()=>{
        if (p.version) review('要為 '+identify(p)+' 重新發給密碼嗎？原密碼會失效。',issue);
        else issue();
      });
      row.append(name,login,reset);
      if (p.enabled) row.append(button('停用',()=>review('要停用 '+identify(p)+' 的查詢帳密嗎？',()=>send('disable',p.id))));
      list.append(row);
    }
    el('accountTools').hidden=false;
    if (!data.people.length) notice('請先加入學生。');
    if (!data.slips?.length) return;
    el('accountTools').hidden=true;
    el('issued').hidden=false;
    const people=new Map(data.people.map(p=>[p.id,p]));
    for (const slip of data.slips) {
      const card=document.createElement('div'), name=document.createElement('strong');
      const login=document.createElement('code'), secret=document.createElement('code');
      const url=document.createElement('small');
      name.textContent=identify(people.get(slip.id));
      login.textContent=slip.login;secret.textContent=slip.password;
      url.textContent=el('familyAddress').href;
      card.append(name,url,document.createTextNode('學生帳號 '),login,document.createElement('br'),document.createTextNode('學生密碼 '),secret);
      cards.append(card);
    }
    timer=clock.setTimeout(close,300000);
  }
  async function send(op,id) {
    if (!signedIn() || !term || !dialog.open) return;
    const request=++serial;
    action=null;
    clock.clearTimeout(timer);
    el('accountTools').hidden=el('accountReview').hidden=el('issued').hidden=true;
    list.replaceChildren();cards.replaceChildren();
    notice(op==='status'?'正在讀取學生帳密狀態…':'正在更新，請稍候…');
    try {
      const command={op};
      if (op!=='status') command.revision=version;
      if (id) command.id=id;
      if (op==='issue'||op==='missing') {
        const bytes=window.crypto.getRandomValues(new Uint8Array(32));
        command.entropy=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
      }
      const result=await api.accounts(term,command);
      if (request!==serial || !signedIn() || !dialog.open) return;
      if (result.error) throw Error();
      notice(op==='disable'?'已停用。':'');
      render(result);
    } catch {
      if (request===serial) notice('無法確認結果，請關閉後重新查看。若未取得密碼，請對該學生使用「重設密碼」。');
    }
  }
  el('issueMissing').onclick=()=>review('只為尚未建立帳密的學生發放。已發放或已停用者不會變更。',()=>send('missing'));
  el('confirmAccount').onclick=()=>action?.();
  el('cancelAccount').onclick=()=>{action=null;el('accountReview').hidden=true;el('accountTools').hidden=false;};
  el('accountReturn').onclick=()=>send('status');
  el('printCards').onclick=()=>window.print();
  el('accountClose').onclick=close;
  dialog.oncancel=e=>{e.preventDefault();close();};
  return {close,open(id){
    if (!signedIn() || !id || id==='@new') return;
    clear();term=id;dialog.showModal();return send('status');
  }};
}
