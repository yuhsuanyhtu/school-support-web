export function bindToolbar({el, document, state, history, draft, blockedGrid, reviewGrid, clearReview, controls}) {
  el('history').onclick=()=>{
    if(blockedGrid() || !state.loaded || draft()) return;
    el('versions').hidden=false;
    el('gridWrap').hidden=true;
    const list=el('versionList');
    list.replaceChildren();
    [...history.list(state.term)].reverse().forEach(({number,rows,time,action},i)=>{
      const row=document.createElement('div');
      const label=document.createElement('span');
      label.textContent='第 '+number+' 版 · '+time+' · '+action+' · '+rows.length+' 人'+(i?'':'（目前）');
      row.append(label);
      if(i) {
        const btn=document.createElement('button');
        btn.textContent='預覽第 '+number+' 版';
        btn.type='button';btn.className='quiet';
        btn.onclick=()=>reviewGrid('restore',rows,'還原第 '+number+' 版','確認還原');
        row.append(btn);
      }
      list.append(row);
    });
    controls();
    el('closeHistory').focus();
  };
  el('closeHistory').onclick=()=>{clearReview();controls();el('history').focus();};

  return {};
}
