// Keep credentials out of grid drafts, undo snapshots and ordinary roster requests.
export function mountAccounts({el,document,window,api,signedIn,controls}) {
  let serial=0;
  const note=text=>{el('passwordNotice').textContent=text;};
  let busy=false,activeTerm='';
  const valid=value=>value.length>=8 && value.length<=64 && !/[\s\x00-\x1f\x7f]/.test(value);
  const validNumber=value=>/^[A-Za-z0-9-]{1,32}$/.test(value);
  function paste(event,row,lines) {
    event.preventDefault();
    event.stopPropagation?.();
    if(busy || !signedIn() || event.target?.disabled || event.target?.readOnly) return;
    const start=lines.indexOf(row);
    const raw=event.clipboardData?.getData('text/plain');
    if(!raw || start<0) return;
    const normalized=raw.replace(/\r\n?/g,'\n'), values=normalized.split('\n');
    if(values.at(-1)==='' && values.some(Boolean)) values.pop();
    if(values.length>500 || raw.includes('\t')) return note('請只貼上 Password 一欄，每次最多 500 列。');
    const edits=[];
    for(const [offset,value] of values.entries()) {
      if(value==='***') continue;
      const target=lines[start+offset];
      if(!target?.name.trim() || (value && !valid(value)) || (target.id && !target.passwordEditor)) {
        return note('第 '+(start+offset+1)+' 列尚無學生、正在載入或密碼格式不符。請輸入 8–64 個字元，不含空白。整批未變更。');
      }
      if(!target.id && !value) continue;
      if(target.id && !target.passwordEditor.canEdit) {
        if(!value) continue;
        return note('第 '+(start+offset+1)+' 列密碼已由家庭修改。請先按同列「重設密碼」，整批未變更。');
      }
      if(!target.id || value!==target.passwordEditor.value) edits.push({target,value});
    }
    if(!edits.length) return note('沒有需要變更的密碼。');
    if(edits.some(e=>e.target.id) && edits.some(e=>!e.target.id))
      return note('請先儲存名冊後再一起貼上。整批未變更。');
    if(edits.length>1 && edits.some(e=>e.target.id) &&
       !window.confirm('將依目前列順序套用 '+edits.length+' 筆 Password；空白會鎖定既有帳號。確定更新？')) return;
    const saved=edits.filter(e=>e.target.id);
    for(const {target,value} of edits) if(!target.id) target.passwordDraft.value=value;
    if(saved.length) return apply(saved,serial);
    note('密碼已填入，名冊儲存後會依學生逐筆更新。');
  }
  function pasteNumbers(event,row,lines) {
    const raw=event.clipboardData?.getData('text/plain');
    if(raw?.includes('\t')) return pasteCredentials(event,row,lines,raw);
    event.preventDefault();
    event.stopPropagation?.();
    if(busy || !signedIn() || event.target?.disabled) return;
    const start=lines.indexOf(row);
    if(!raw || start<0) return;
    const values=raw.replace(/\r\n?/g,'\n').replace(/\n$/,'').split('\n');
    if(values.length>500 || raw.includes('\t')) return note('請只貼上學號一欄，每次最多 500 列。');
    const edits=[];
    for(const [offset,value] of values.entries()) {
      if(value==='') continue;
      const target=lines[start+offset], editor=target?.id?target.numberEditor:target?.numberDraft;
      if(!target?.name.trim() || !editor || !validNumber(value))
        return note('第 '+(start+offset+1)+' 列尚無學生、正在載入或學號格式不符。學號限 1–32 個英文字母、數字或連字號。整批未變更。');
      if(value!==editor.value) edits.push({target,value});
    }
    if(!edits.length) return note('沒有需要變更的學號。');
    if(edits.some(e=>e.target.id) && edits.some(e=>!e.target.id))
      return note('請先儲存名冊後再一起貼上學號。整批未變更。');
    if(edits.length>1 && edits.some(e=>e.target.id) &&
       !window.confirm('將依目前列順序設定 '+edits.length+' 筆學號，空白列略過。確定更新？')) return;
    const saved=edits.filter(e=>e.target.id);
    for(const {target,value} of edits) if(!target.id) target.numberDraft.value=value;
    if(saved.length) return applyNumbers(saved,serial);
    note('學號已填入，名冊儲存後會依學生逐筆更新。');
  }
  async function pasteCredentials(event,row,lines,raw) {
    event.preventDefault();
    event.stopPropagation?.();
    if(busy || !signedIn() || event.target?.disabled) return;
    const start=lines.indexOf(row);
    if(!raw || start<0) return;
    let values=raw.replace(/\r\n?/g,'\n').split('\n').map(line=>line.split('\t'));
    if(values.length>1 && values.at(-1).every(value=>value==='')) values.pop();
    if(values[0]?.length===2 && /^(學號|student (id|number))/i.test(values[0][0].trim()) &&
       /^password$/i.test(values[0][1].trim())) values.shift();
    if(!values.length || values.length>500 || values.some(cells=>cells.length!==2))
      return note('請從學號欄貼上「學號＋Password」兩欄，每次最多 500 列。整批未變更。');
    const edits=[];
    for(const [offset,[number,password]] of values.entries()) {
      const target=lines[start+offset];
      if(!target?.name.trim() || number && !validNumber(number) || password && !valid(password))
        return note('第 '+(start+offset+1)+' 列尚無學生，或學號／Password 格式不符。整批未變更。');
      const numberEditor=target.id?target.numberEditor:target.numberDraft;
      const passwordEditor=target.id?target.passwordEditor:target.passwordDraft;
      if(!numberEditor || !passwordEditor)
        return note('第 '+(start+offset+1)+' 列正在載入，整批未變更。');
      if(target.id && !passwordEditor.canEdit)
        return note('第 '+(start+offset+1)+' 列密碼已由家庭修改。請先按同列「重設密碼」，整批未變更。');
      edits.push({target,number,password});
    }
    if(edits.some(edit=>edit.target.id) && edits.some(edit=>!edit.target.id))
      return note('貼上範圍跨越已儲存與新增列。請先儲存名冊後再貼上，整批未變更。');
    if(!edits[0].target.id) {
      edits.forEach(({target,number,password})=>{
        target.numberDraft.value=number;
        target.passwordDraft.value=password;
      });
      note('已填入 '+edits.length+' 筆學號與 Password；儲存名冊後會依學生列設定。');
      return;
    }
    if(!window.confirm('將依目前列順序套用 '+edits.length+' 筆學號與 Password；空白 Password 會鎖定帳號。確定更新？')) return;
    const request=serial;
    busy=true;controls();note('批次儲存學號與 Password 中…');
    try {
      const changes=edits.map(({target,number,password})=>({id:target.id,
        previousNumber:target.numberEditor.value,number,version:target.account.version,password}));
      const result=await api.accounts(activeTerm,{op:'inlineBatch',changes});
      if(request!==serial || !signedIn()) return;
      if(result.error) {
        const messages={DUPLICATE:'批次資料含重複或已使用的學號，整批未變更。',
          PROTECTED:'批次範圍含家庭已修改的密碼，請先逐列按「重設密碼」。整批未變更。',
          STALE:'名冊或帳密已在其他視窗變更，整批未變更。請重新讀取。'};
        note(messages[result.error]||'學號或 Password 格式不符，整批未變更。');
        return;
      }
      note('學號與 Password 已儲存 '+edits.length+' / '+edits.length+' 筆。');
      await open(activeTerm,lines);
    } catch {
      if(request===serial) note('無法確認批次更新結果。請重新讀取名冊後核對，勿重複貼上。');
    } finally {
      if(request===serial){busy=false;controls();}
    }
  }
  function draft(row,lines) {
    if(row.id || el('openMarks').hidden || !signedIn()) return;
    const number=document.createElement('input');
    number.autocomplete='off';number.spellcheck=false;number.maxLength=32;number.placeholder='選填';
    number.setAttribute('aria-label','第 '+(lines.indexOf(row)+1)+' 列學號');
    number.onpaste=e=>pasteNumbers(e,row,lines);
    number.oninput=()=>{
      const bad=number.value && (!row.name.trim()||!validNumber(number.value));
      number.setAttribute('aria-invalid',String(!!bad));
      note(bad?'請先填姓名；學號限英文字母、數字或連字號。':'名冊儲存後會設定學號。');
    };
    row.numberDraft=number;
    row.numberCell.replaceChildren(number);
    const field=document.createElement('input');
    field.autocomplete='off';field.spellcheck=false;
    field.placeholder='可貼上密碼';
    field.setAttribute('aria-label','第 '+(lines.indexOf(row)+1)+' 列密碼');
    field.onpaste=e=>paste(e,row,lines);
    field.oninput=()=>{
      const bad=field.value && (!row.name.trim()||!valid(field.value));
      field.setAttribute('aria-invalid',String(!!bad));
      note(bad?'請先填姓名，密碼需 8–64 個字元，不含空白。':'名冊儲存後會設定密碼。');
    };
    row.passwordDraft=field;
    row.secret.replaceChildren(field);
  }
  function ready(lines) {
    const numberIndex=lines.findIndex(row=>row.numberDraft?.value && (!row.name.trim()||!validNumber(row.numberDraft.value)));
    if(numberIndex>=0) {
      note('第 '+(numberIndex+1)+' 列缺少姓名或學號無效，請修正後儲存名冊。');
      return false;
    }
    const index=lines.findIndex(row=>row.passwordDraft?.value && (!row.name.trim()||!valid(row.passwordDraft.value)));
    if(index<0) return true;
    note('第 '+(index+1)+' 列缺少姓名或密碼無效，請修正後儲存名冊。');
    return false;
  }
  async function apply(edits,request) {
    edits.forEach(({target})=>{if(target.passwordEditor) target.passwordEditor.batch=true;});
    busy=true;controls();
    let count=0;
    try {
      for(const {target,value} of edits) {
        if(request!==serial || !signedIn()) return;
        const editor=target.passwordEditor;
        if(!editor || editor.disabled) throw Error();
        if(editor.value===value && editor.enabled) {count++;continue;}
        editor.value=value;
        const ok=await editor.onchange();
        if(request!==serial || !signedIn()) return;
        if(!ok) throw Error();
        count++;
        note('密碼已儲存 '+count+' / '+edits.length+' 筆。');
      }
    } catch {
      if(request===serial) note('密碼已確認 '+count+' / '+edits.length+' 筆。其餘未確認，已停止。請重新讀取後核對，勿重複貼上。');
    } finally {
      edits.forEach(({target})=>{if(target.passwordEditor) target.passwordEditor.batch=false;});
      if(request===serial){busy=false;controls();}
    }
  }
  async function applyNumbers(edits,request) {
    edits.forEach(({target})=>{if(target.numberEditor) target.numberEditor.batch=true;});
    busy=true;controls();
    let count=0;
    try {
      for(const {target,value} of edits) {
        if(request!==serial || !signedIn()) return;
        const editor=target.numberEditor;
        if(!editor || editor.disabled) throw Error();
        editor.value=value;
        const ok=await editor.onchange();
        if(request!==serial || !signedIn()) return;
        if(!ok) throw Error();
        count++;
        note('學號已儲存 '+count+' / '+edits.length+' 筆。');
      }
    } catch {
      if(request===serial) note('學號已確認 '+count+' / '+edits.length+' 筆。其餘未確認，已停止，請重新讀取後核對。');
    } finally {
      edits.forEach(({target})=>{if(target.numberEditor) target.numberEditor.batch=false;});
      if(request===serial){busy=false;controls();}
    }
  }
  function close(){++serial;busy=false;activeTerm='';note('');}
  async function open(term,lines,pending=new Map(),accountSnapshot) {
    close();
    activeTerm=term;
    if (!signedIn() || el('openMarks').hidden || !lines.some(r=>r.id)) return;
    const request=serial;
    const current=()=>request===serial && signedIn();
    const passwords=pending instanceof Map?pending:(pending?.passwords||new Map());
    const numbers=pending instanceof Map?new Map():(pending?.numbers||new Map());
    if(passwords.size||numbers.size){busy=true;controls();}
    note('讀取學號與密碼中…');
    try {
      const data=accountSnapshot===undefined?await api.accounts(term,{op:'inline'}):accountSnapshot;
      if (!current()) return;
      if(!data||!Array.isArray(data.people)||accountSnapshot!==undefined&&data.term!==term)throw Error();
      const people=new Map(data.people.map(p=>[p.id,p]));
      const saved=lines.filter(r=>r.id);
      // Validate the whole learner mapping before rendering a single account cell.
      if((accountSnapshot!==undefined&&(people.size!==saved.length||data.people.length!==saved.length))||saved.some(row=>{
        const p=people.get(row.id);
        // Legacy post-save callers may still hold a differently formatted or edited
        // seat; only the combined read promises the exact, same-lock roster snapshot.
        return !p||accountSnapshot!==undefined&&p.seat!==row.seat||typeof p.number!=='string'||typeof p.version!=='string'||
          typeof p.enabled!=='boolean'||typeof p.password!=='string';
      }))throw Error();
      for (const row of lines) {
        if (!row.id) continue;
        row.passwordDraft=null;
        const person=people.get(row.id);
        if (!person) throw Error();
        row.account=person;
        const number=document.createElement('input');
        number.autocomplete='off';number.spellcheck=false;number.maxLength=32;
        number.value=person.number;number.placeholder='選填';
        number.setAttribute('aria-label',row.name+' 的學號');
        number.onpaste=e=>pasteNumbers(e,row,lines);
        number.onkeydown=e=>{
          if (e.isComposing) return;
          if (e.key==='Escape') number.value=person.number;
          if (['Enter','Escape'].includes(e.key)) {e.preventDefault();number.blur();}
        };
        number.onchange=async()=>{
          if (!current() || number.disabled) return false;
          const value=number.value.trim();
          number.value=person.number;
          if (value===person.number) return true;
          if (value && !validNumber(value)) {note('學號限 1–32 個英文字母、數字或連字號。');return false;}
          const ownLock=!busy;
          if(ownLock){busy=true;controls();}
          number.disabled=true;note('儲存學號中…');
          try {
            const result=await api.accounts(term,{op:'number',id:person.id,previous:person.number,number:value});
            if (!current()) return false;
            if (result.error==='DUPLICATE') {note('此學號已使用，請核對其他班級與本班名冊。原學號未變更。');return false;}
            if (!result.changed) throw Error();
            number.value=person.number=value;
            note(value?'學號已儲存。':'學號已清除，仍可使用班級與座號登入。');
            return true;
          } catch {
            if (current()) note('無法確認學號是否更新，請重新讀取名冊。');
            return false;
          } finally {if(current()){number.disabled=false;if(ownLock){busy=false;controls();}}}
        };
        row.numberEditor=number;
        row.numberCell.replaceChildren(number);
        const reset=document.createElement('button');
        reset.type='button';reset.textContent='重設密碼';
        reset.setAttribute('aria-label','重設 '+row.name+' 的密碼');
        row.resetButton=reset;row.actions.append(reset);
        function renderCell() {
          row.secret.replaceChildren();
          const input=document.createElement('input');
          input.autocomplete='off';input.spellcheck=false;input.value=person.enabled?person.password:'';
          input.placeholder=person.enabled?'':(person.version?'帳號已鎖定':'可貼上密碼');
          input.setAttribute('aria-label',row.name+' 的密碼');
          row.passwordEditor=input;
          input.canEdit=!person.version || (person.enabled && person.password!=='***');
          input.readOnly=busy||!input.canEdit;
          input.enabled=person.enabled;
          input.configured=!!person.version;
          input.forcedReset=false;
          input.onpaste=e=>{
            if(!current()) {e.preventDefault();return;}
            if(!input.canEdit) {e.preventDefault();e.stopPropagation?.();note('此密碼已由家庭修改，請先按同列「重設密碼」。');return;}
            return paste(e,row,lines);
          };
          input.onfocus=()=>input.select();
          input.onkeydown=e=>{
            if (e.isComposing) return;
            if (e.key==='Escape') {e.preventDefault();renderCell();note(person.password==='***'?'已取消重設，密碼維持隱藏。':'已取消密碼變更。');return;}
            if (['Enter','Escape'].includes(e.key)) {e.preventDefault();input.blur();}
          };
          async function save(op) {
            if (!current() || input.disabled || input.readOnly) return false;
            const cmd={op,id:person.id,version:person.version};
            if (op!=='disableCell') {
              const value=input.value;
              if (!value || value==='***' || value===person.password) {renderCell();note(person.password==='***'?'已取消重設，密碼維持隱藏。':person.version?'密碼未變更。':'密碼仍空白，帳號維持鎖定。');return false;}
              if (!valid(value)) {renderCell();note('密碼需 8–64 個字元，不可含空白。原密碼未變更。');return false;}
              if (op==='enableCell' && person.version && !input.batch &&
                  !window.confirm('設定新密碼並重新啟用家庭查詢？')) return;
              cmd.password=value;
            }
            const ownLock=!busy;
            if(ownLock){busy=true;controls();}
            input.disabled=reset.disabled=true;
            note('儲存密碼中…');
            try {
              const result=await api.accounts(term,cmd);
              if (!current()) return;
              if (!result.changed) throw Error();
              if (op==='disableCell') {
                Object.assign(person,{enabled:false,password:'',version:result.version});
                renderCell();
                note('密碼已清空，帳號已鎖定。');
                return true;
              }
              Object.assign(person,{enabled:true,password:cmd.password,version:result.version});
              renderCell();
              note('密碼已更新，請私下交給該家庭。');
              return true;
            } catch {
              if (current()) {renderCell();note('無法確認密碼是否更新。請重新讀取名冊後核對。');}
              return false;
            } finally {if(current() && ownLock){busy=false;controls();}}
          }
          input.onchange=()=>save(person.enabled && input.value==='' && !input.forcedReset?
            'disableCell':(person.enabled?'resetCell':'enableCell'));
          reset.disabled=busy;
          reset.onclick=()=>{
            if(!current()||busy) return;
            input.canEdit=true;input.forcedReset=true;input.readOnly=false;input.value='';input.placeholder='輸入新密碼';input.focus();
            note('請輸入 8–64 個字元的新密碼；按 Esc 或留空可取消。');
          };
          row.secret.append(input);
        }
        renderCell();
      }
      if(passwords.size||numbers.size) {
        const targets=new Map(lines.filter(r=>r.id).map(r=>[r.id,r]));
        if(numbers.size) await applyNumbers(Array.from(numbers,([id,value])=>({target:targets.get(id),value})),request);
        if(passwords.size) await apply(Array.from(passwords,([id,value])=>({target:targets.get(id),value})),request);
      } else if(data.pending) note('前次四欄儲存未確認；家庭查詢暫停。請核對整班四欄並重新確認儲存。');
      else note('Password 空白代表帳號鎖定；可逐格輸入或向下貼上。*** 代表家庭已改密碼，請先按同列「重設密碼」。');
      return request;
    } catch {if(current()) {busy=false;controls();note('學號與密碼未載入，密碼未確認。請重新讀取名冊。');}}
  }
  return {open,close,draft,ready,get busy(){return busy;}};
}
