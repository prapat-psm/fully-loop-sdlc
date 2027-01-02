import assert from 'node:assert/strict';
const scopes={
  EP:/^$/,
  ST:/^EP-\d{3,}$/,
  TK:/^(EP-\d{3,}(\/ST-\d{3,})?)?$/,
  BUG:/^(EP-\d{3,}(\/ST-\d{3,})?)?$/
};
// One counter per type for the whole SDLC folder, so "TK-099" alone names one task.
export function nextId(history:string[],type:keyof typeof scopes,parent=''){
  assert(scopes[type].test(parent)&&(!parent||history.includes(parent)),'Invalid parent');
  let max=0;
  for(const id of history.flatMap(x=>x.split('/')))
    if(id.startsWith(type+'-'))max=Math.max(max,Number(id.slice(type.length+1)));
  return (parent?parent+'/':'')+type+'-'+String(max+1).padStart(3,'0');
}
