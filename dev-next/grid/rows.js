export const cellData = r => ({seat:r.seat.trim().replace(/^0+(?=\d)/,''),name:r.name.trim(),
  ...(r.id ? {id:r.id,version:r.version} : {})});
export const keyOf = rows => JSON.stringify(rows.map(r=>[r.id,r.seat,r.name]));
export const byId = (a,b) => String(a.id).localeCompare(String(b.id));
export const labelOf = r=>(r.seat?r.seat.padStart(2,'0')+' 號 ':'座號待補 ')+r.name;
