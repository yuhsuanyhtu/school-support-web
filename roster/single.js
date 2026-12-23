export function createEditor({el, document, state, grid, controls, notice, classTitle, rosterAction}) {
  function draft() {
    return !!(state.editing || el('seat').value || el('studentName').value);
  }
  function resetEditor() {
    state.editing = null;
    el('seat').value = el('studentName').value = '';
    el('mode').textContent = '新增學生';
    el('save').textContent = '新增並儲存';
    for (const row of el('students').children) row.className = 'row';
    controls();
  }
  function displayStudents(rows) {
    const list = el('students');
    list.replaceChildren();
    el('listHeading').textContent = classTitle();
    el('total').textContent = rows.length + ' 人';
    el('empty').hidden = rows.length !== 0;
    const batch=document.createDocumentFragment();
    for (const item of rows) {
      const row = document.createElement('div');
      row.className = 'row';
      row.setAttribute('role', 'listitem');
      const seat = document.createElement('strong');
      seat.textContent = item.seat?item.seat.padStart(2, '0'):'待補';
      if(!item.seat) seat.className='missingSeat';
      const name = document.createElement('span');
      name.textContent = item.name;
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'quiet';
      edit.textContent = '編輯';
      edit.setAttribute('aria-label', '編輯 ' + (item.seat?item.seat+' 號':item.name));
      edit.onclick = () => {
        if (state.renaming || !state.loaded || grid.blockedGrid()) return;
        if (draft()) {
          notice('請先儲存或取消目前的輸入。', true);
          el('seat').focus();
          return;
        }
        state.editing = { id: item.id, version: item.version };
        row.className = 'row active';
        el('mode').textContent = '編輯學生';
        el('save').textContent = '儲存變更';
        el('seat').value = item.seat;
        el('studentName').value = item.name;
        notice('正在編輯原座號 ' + item.seat + ' 號。');
        controls();
        el('seat').focus();
      };
      row.append(seat, name, edit);
      batch.append(row);
    }
    list.append(batch);
  }
  el('seat').oninput = el('studentName').oninput = controls;
  el('discard').onclick = () => { resetEditor(); notice('已取消。'); el('seat').focus(); };
  el('editor').onsubmit = event => {
    event.preventDefault();
    if (!state.renaming && state.loaded && !state.busy) rosterAction({
      ...state.editing, seat: el('seat').value, name: el('studentName').value
    });
  };

  return {resetEditor, draft, displayStudents};
}
