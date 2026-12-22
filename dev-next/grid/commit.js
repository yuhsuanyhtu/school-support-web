// Reconcile a save against the rows sent, keeping later keystrokes intact.
export function revision(original, rows, mode) {
  const base=original.map(({id,version})=>({id,version}));
  const keep=new Set(rows.map(r=>r.id));
  const remove=base.filter(r=>!keep.has(r.id)).map(r=>r.id);
  return {base,rows,remove,mode};
}

export function bindSavedRows(result, rows, sent) {
  const saved = new Map(result.students.map(r => [r.id, r]));
  rows.forEach((row,i) => {
    const r = saved.get(result.boundIds[i]);
    if (!r || r.seat !== row.seat || r.name !== row.name || (row.id && row.id !== r.id)) throw Error('MISMATCH');
    sent[i].id = r.id;
    sent[i].version = r.version;
  });
}
