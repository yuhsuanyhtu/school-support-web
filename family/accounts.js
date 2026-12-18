// Keep credentials out of grid drafts, undo snapshots and ordinary roster requests.
export function mountAccounts({el,document,window,api,signedIn}) {
  let serial=0;
  const note=text=>{el('passwordNotice').textContent=text;};
  function close(){++serial;note('');}
  async function open(term,lines) {
    close();
    if (!signedIn() || el('openMarks').hidden || !lines.some(r=>r.id)) return;
    const request=serial;
    const current=()=>request===serial && signedIn();
    note('讀取學生帳密中…');
    try {
      const data=await api.accounts(term,{op:'inline'});
      if (!current()) return;
      const people=new Map(data.people.map(p=>[p.id,p]));
      for (const row of lines) {
        if (!row.id) continue;
        const person=people.get(row.id);
        if (!person) throw Error();
        row.login.textContent=person.login;
        function renderCell() {
          row.secret.replaceChildren();
          const input=document.createElement('input'), disable=document.createElement('button');
          input.autocomplete='off';input.spellcheck=false;input.value=person.enabled?person.password:'';
          input.placeholder=person.enabled?'':'已停用';
          input.setAttribute('aria-label',row.name+' 的密碼');
          input.onfocus=()=>input.select();
          input.onkeydown=e=>{
            if (e.isComposing) return;
            if (e.key==='Escape') input.value=person.password;
            if (['Enter','Escape'].includes(e.key)) {e.preventDefault();input.blur();}
          };
          async function save(op) {
            if (!current() || input.disabled) return;
            const cmd={op,id:person.id,version:person.version};
            if (op!=='disableCell') {
              const value=input.value;
              input.value=person.password;
              if (!value || value==='***' || value===person.password) return;
              if (value.length<8 || value.length>64 || /\s/.test(value)) return note('密碼需 8–64 個字元，不可含空白。原密碼未變更。');
              if (op==='enableCell' && !window.confirm('設定新密碼並重新啟用家庭查詢？')) return;
              cmd.password=value;
            } else if (!window.confirm('確定停用「'+row.name+'」的家庭查詢？')) return;
            input.disabled=disable.disabled=true;
            note('儲存帳密中…');
            try {
              const result=await api.accounts(term,cmd);
              if (!current()) return;
              if (!result.changed) throw Error();
              if (op==='disableCell') {
                await open(term,lines);
                return;
              }
              Object.assign(person,{enabled:true,password:cmd.password,version:result.version});
              renderCell();
              note('密碼已更新，請私下交給該家庭。');
            } catch {
              if (current()) note('無法確認密碼是否更新。請重新讀取名冊後核對。');
            }
          }
          input.onchange=()=>save(person.enabled?'resetCell':'enableCell');
          disable.type='button';disable.textContent='停用';disable.onclick=()=>save('disableCell');
          disable.hidden=!person.enabled;
          row.secret.append(input,disable);
        }
        renderCell();
      }
      note('直接修改 Password，按 Enter 或移開焦點儲存。*** 代表密碼已隱藏。請勿分享整份名冊。');
      return request;
    } catch {if(current()) note('學生帳密未載入，請重新讀取名冊。');}
  }
  return {open,close};
}
