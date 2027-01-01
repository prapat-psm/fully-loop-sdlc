import {checkCapacity} from "./policy.ts";
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
export const read=(path:string)=>readFileSync(path,'utf8');
export interface Flow {
  start:string;
  nodes:Record<string,[string,Record<string,string>]>;
  cases:Record<string,[string[],string]>;
}
export function render({start,nodes,cases}:Flow){
  const lines=['# Flow','','~~~mermaid','flowchart TD'];
  const visiting=new Set<string>(),seen=new Set<string>(),edges=new Set<string>();
  function visit(id:string){
    assert(Object.hasOwn(nodes,id) && /^[a-zA-Z][a-zA-Z0-9_]*$/.test(id) && id!=='end','invalid node');
    assert(!visiting.has(id),'cycle');
    if(seen.has(id))return;
    visiting.add(id);
    const [label,next]=nodes[id];
    assert(label && !/["<>\n]/.test(label),'invalid label');
    lines.push('  '+id+'["'+label+'"]');
    for(const [action,to] of Object.entries(next)){
      assert(/^[\w-]+$/.test(action));
      edges.add(id+':'+action);
      lines.push('  '+id+' -->|'+action+'| '+to);
      visit(to);
    }
    visiting.delete(id);
    seen.add(id);
  }
  visit(start);
  assert.equal(seen.size,Object.keys(nodes).length,'unreachable');
  lines.push('~~~','','|Case|Trace|Expected|Actual|Result|','|---|---|---|---|---|');
  const results=new Map<string,string>(),types=new Set<string>();
  for(const [name,[actions,expected]] of Object.entries(cases)){
    const type=name.split('-')[0];
    assert(['success','fail'].includes(type));
    types.add(type);
    let id=start;
    const trace=[id];
    for(const a of actions){
      const next=nodes[id][1];
      assert(Object.hasOwn(next,a),'invalid action');
      edges.delete(id+':'+a);
      id=next[a]; trace.push(a,id);
    }
    assert.equal(id,expected,name);
    assert.equal(Object.keys(nodes[id][1]).length,0,'not terminal');
    assert(!results.has(id)||results.get(id)===type,'overlapping outcomes');
    results.set(id,type);
    lines.push('|'+[name,trace.join(' → '),expected,id,'PASS'].join('|')+'|');
  }
  assert.equal(types.size,2,'need success and fail');
  assert(!edges.size,'untested '+[...edges]);
  return lines.join('\n')+'\n';
}
interface Story {id:string;fr:string;title:string;test:string;needs:string[];points:number}
export function sprint(budget:number,fail=false){
  checkCapacity([budget]);
  assert(Number.isSafeInteger(budget)&&budget>=0,'Invalid budget');
  const d:{brief:string;epic:string;stories:Story[]}=JSON.parse(read('demo.json'));
  const dir='runs/'+(fail?'fail':budget);
  mkdirSync(dir,{recursive:true});
  const trace=[d.brief,d.epic],ids=new Set<string>(),chosen=new Set<string>();
  const save=()=>writeFileSync(dir+'/trace.md',['# Run log','','~~~mermaid','flowchart TD',...trace.map((_,i)=>(i?'N'+(i-1)+' --> ':'')+'N'+i+'["Step '+(i+1)+'"]'),'~~~','',...trace.map((x,i)=>(i+1)+'. '+x),''].join('\n'));
  if(fail)d.stories[1].test='';
  for(const s of d.stories){
    if(!s.id||ids.has(s.id)||!s.fr||!s.test?.trim()||!Number.isInteger(s.points)||s.points<=0||!s.needs.every(k=>ids.has(k))){
      trace.push('Review FAIL '+s.id);save();throw Error(trace.at(-1));
    }
    ids.add(s.id);
  }
  trace.push('Review PASS');
  let used=0;
  const board=['# '+d.epic,'','|Story|Status|SP|Test|','|---|---|---|---|'];
  for(const s of d.stories){
    const missing=s.needs.filter(k=>!chosen.has(k));
    const status=missing.length?'Backlog · รอ '+missing.join(','):used+s.points>budget?'Backlog · เกินงบ':'Sprint 1';
    if(status==='Sprint 1'){used+=s.points;chosen.add(s.id)}
    trace.push(s.id+' '+status);
    board.push('|'+[s.fr+' → '+s.id+' '+s.title,status,s.points,s.test].join('|')+'|');
  }
  const result=used+'/'+budget+' SP';
  trace.push(result);save();
  writeFileSync(dir+'/board.md',board.join('\n')+'\n\n'+result+'\n');
  return result;
}
