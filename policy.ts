import assert from 'node:assert/strict';
export const ceiling = 21;
export function checkCapacity(points:number[]){
  assert(points.every(x=>Number.isSafeInteger(x)&&x>=0),'Invalid estimate');
  const total=points.reduce((a,b)=>a+b,0);
  assert(total<=ceiling,'Sprint exceeds 21 SP');
  return total;
}
const scopes={
  EP:/^$/,
  ST:/^EP-\d{3,}$/,
  TK:/^(EP-\d{3,}(\/ST-\d{3,})?)?$/,
  BUG:/^(EP-\d{3,}(\/ST-\d{3,})?)?$/
};
// Include retired IDs in history so deleting a card cannot recycle its number.
export function nextId(history:string[],type:keyof typeof scopes,parent=''){
  assert(scopes[type].test(parent)&&(!parent||history.includes(parent)),'Invalid parent');
  const prefix=(parent?parent+'/':'')+type+'-';
  let max=0;
  for(const id of history){
    if(!id.startsWith(prefix))continue;
    const tail=id.slice(prefix.length);
    if(/^\d+$/.test(tail))max=Math.max(max,Number(tail));
  }
  return prefix+String(max+1).padStart(3,'0');
}
