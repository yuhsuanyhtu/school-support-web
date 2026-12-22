// The workbook stays in the browser. Only selected seat/name values are sent on confirmation.
export function parseCSV(text, separator = ',') {
  const rows = [];
  let cells = [], field = '', quoted = false, closed = false, line = 1, start = 1;
  function endCell() {
    cells.push(field);
    if (cells.length > 512) throw Error('欄位過多，請只保留名冊欄位。');
    field = '';
    closed = false;
  }
  for (let i = 0; i <= text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === undefined) throw Error('第 ' + start + ' 列引號未成對。');
      if (ch === '"') {
        if (text[i+1] === '"') { field += ch; i++; }
        else { quoted = false; closed = true; }
      } else { field += ch; if (ch === '\n') line++; }
    } else if (ch === separator) endCell();
    else if (ch === '\r' || ch === '\n' || ch === undefined) {
      endCell();
      if (cells.some(x => x.trim())) rows.push({line:start,cells});
      if (rows.length > 501) throw Error('每次最多 500 人。');
      if (ch === '\r' && text[i+1] === '\n') i++;
      start = ++line;
      cells = [];
    } else if (ch === '"' && !field && !closed) quoted = true;
    else if (closed || ch === '"') throw Error('第 ' + line + ' 列 CSV 格式不正確。');
    else field += ch;
  }
  return rows;
}

export function pastedRows(text) {
  if (text.length > 2097152 || new TextEncoder().encode(text).length > 2097152) {
    throw Error('請將貼上內容限制在 2 MB 以內。');
  }
  const header = text.split(/\r?\n/, 1)[0];
  return parseCSV(text,header.includes('\t') ? '\t' : ',');
}
