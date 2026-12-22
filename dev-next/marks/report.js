export function mountReport({document,el,api,signedIn}) {
  const dialog=el('reportDialog'),view=el('reportView'),status=el('reportStatus');
  const table=el('reportBody'),publish=el('reportPublish'),save=el('officialSave');
  let generation=0,base,current;
  const number=x=>x==null?'—':Number(x).toFixed(2);
  function wipe() {
    table.replaceChildren();current=null;
    for (const id of ['officialSource','officialBands','officialRanks']) el(id).value='';
    el('sameClass').checked=false;
    publish.disabled=save.disabled=true;
  }
  function close() {
    generation++;base=null;wipe();status.textContent=el('reportTitle').textContent='';
    if (dialog.open) dialog.close();
  }
  function row(values) {
    const tr=document.createElement('tr');
    for (const val of values) {
      const cell=document.createElement('td');
      cell.textContent=String(val??'—');tr.append(cell);
    }
    table.append(tr);
  }
  function render(data) {
    wipe();current=data;
    row(['座號','姓名',...base.subjects,'總分','平均','班排','校排']);
    for (const s of data.students) row([s.seat,s.name,...s.marks.map(v=>v===''?'未登分':v==='缺考'?v:number(v)),
      number(s.total),number(s.average),s.classRank,s.schoolRank]);
    for (const [label,key] of [['人數','count'],['平均','mean'],['最高','max'],['最低','min']])
      row(['',label,...data.stats.map(s=>key==='count'?s.count:number(s[key]))]);
    const bands=['前標','均標','後標'].map((label,i)=>{
      const values=data.stats.map(s=>s.bands[i]);
      row(['',label,...values.map(number)]);return values.join('\t');
    });
    el('officialSource').value=data.source;
    el('sameClass').checked=data.samePopulation;
    el('officialBands').value=bands.join('\n');
    el('officialRanks').value=data.students.map(s=>s.schoolRank??'').join('\n');
    status.textContent=data.stale?'原始資料已異動，請重新核對校方資料。':data.released?'本版本已開放':'本版本尚未開放';
    publish.textContent=data.released?'停止開放本版本':'開放本版本給家庭';
    publish.disabled=data.stale||!data.students.some(s=>s.average!==null);
    save.disabled=false;
  }
  function official() {
    const parse=v=>{
      if(!v.trim()) return null;
      if(!/^[+-]?\d+(\.\d+)?$/.test(v.trim())) throw Error();
      return Number(v);
    };
    const lines=id=>el(id).value.replace(/\r/g,'').split('\n');
    const bands=lines('officialBands').map(line=>line.split('\t').map(parse));
    const ranks=lines('officialRanks').map(parse);
    if (bands.length!==3 || bands.some(b=>b.length!==base.subjects.length)||ranks.length!==base.students.length||
        !el('officialSource').value.trim() || ranks.some(x=>x!==null&&(!Number.isSafeInteger(x)||x<1))) throw Error();
    return {source:el('officialSource').value.trim(),samePopulation:el('sameClass').checked,
      bands:base.subjects.map((_,i)=>bands.map(b=>b[i])),ranks};
  }
  async function send(op) {
    if (!base||!signedIn()||!dialog.open) return;
    const n=++generation;
    let extra={};
    if (op==='official') try {extra=official();} catch {
      status.textContent='請填來源，確認三列並對齊科目、校排每人一列。空白保留欄位。';return;
    }
    const cmd={op,token:current?.token,exam:base.revision,...extra};
    if(op==='read') wipe();
    save.disabled=publish.disabled=view.disabled=true;
    status.textContent='處理中…';
    try {
      const data=await api.report(base.classId,base.sitting,view.value,cmd);
      if (n!==generation||!signedIn()) return;
      if (data.error==='INVALID') {
        status.textContent='未儲存。請檢查成績、校排與三標是否超出同班範圍。';
        save.disabled=!current;return;
      }
      if (data.error) throw Error();
      render(data);
    } catch {
      if (n===generation) {wipe();status.textContent='請關閉後重讀成績並確認版本。';}
    } finally {if(n===generation)view.disabled=false;}
  }
  view.onchange=()=>send('read');
  save.onclick=()=>send('official');
  publish.onclick=()=>send(current?.released?'withdraw':'release');
  el('reportClose').onclick=close;dialog.oncancel=e=>{e.preventDefault();close();};
  return {close,open(data) {
    base=data;view.value='exam';
    el('reportTitle').textContent=data.classes.find(c=>c.id===data.classId).name+' · 第'+data.sitting[1]+'次月考';
    dialog.showModal();return send('read');
  }};
}
