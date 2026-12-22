import {labelOf} from './rows.js';

export function showReview({document, el, notice, original, rows, action, mode, button, credentialCount=0}) {
  const changes=el('changes'), old=new Map(original.map(r=>[r.id,r]));
  let added=0,updated=0;
  function detail(label) {
    const div=document.createElement('div');
    div.textContent=label;
    changes.append(div);
  }
  for(const r of rows){
    const from=old.get(r.id);
    if(!from){added++;detail('新增　'+labelOf(r));}
    else if(from.seat!==r.seat || from.name!==r.name) {
      updated++;
      detail('修改　'+labelOf(from)+' → '+labelOf(r));
    }
    old.delete(r.id);
  }
  for(const r of old.values()) detail('移除　'+labelOf(r));
  el('changeHeading').textContent=action+' · '+el('listHeading').textContent;
  el('changeSummary').textContent='新增 '+added+' 人、修改 '+updated+' 人、移除 '+old.size+' 人。完成後共 '+rows.length+' 人。'+
    (mode==='replace'?'只保留座號已填且與姓名都相符的原學生。未填座號者會重新建立身分。更名或換座請取消並修改原列。':
     mode==='edit' && updated?'修改的列沿用原學生身分。':'')+
    (credentialCount?' 同時更新 '+credentialCount+' 筆學號與 Password；空白 Password 鎖定帳號，不在核對清單顯示密碼。':'');
  el('confirmChange').textContent=button;
  el('confirmChange').hidden=added+updated+old.size+credentialCount===0;
  el('confirmChange').dataset.remove=String(!!old.size);
  el('changeReview').hidden=false;
  el('gridWrap').hidden=true;
  notice(added+updated+old.size+credentialCount?'請核對變更，確認前不會寫入。':'與目前名冊相同，無須寫入。');
  el('changeHeading').focus();
}
