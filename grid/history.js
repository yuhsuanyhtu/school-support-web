import {cellData, keyOf} from './rows.js?v=ecdad57';

export function createHistory() {
  const histories = new Map();
  function record(term,rows,action) {
    const versions = histories.get(term) || [];
    if (!versions.length || keyOf(versions.at(-1).rows)!==keyOf(rows)) {
      const number = versions.length ? versions.at(-1).number+1 : 1;
      versions.push({number,action:versions.length?action:'開啟名冊',rows:rows.map(cellData),
        time:new Date().toLocaleTimeString('zh-TW',{hour12:false,timeZone:'Asia/Taipei'})});
      if (versions.length>12) versions.splice(1,1);
      histories.set(term,versions);
    }
    return versions.at(-1).number;
  }

  return {
    record,
    list: term => histories.get(term) || [],
    forget: term => histories.delete(term),
    clear: () => histories.clear()
  };
}
