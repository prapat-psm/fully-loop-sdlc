// Check a finished plan. The AI runs the same check in its workspace before it stops.
import assert from 'node:assert/strict';
import {lstatSync} from 'node:fs';
import {join} from 'node:path';
import {checkCapacity} from './policy.ts';
import {read,render} from './workflow.ts';

const names=[...['brief','discovery','prd','scope','epics','stories','tests','tasks','sprint','risks','review','flow-review','verification','state','preview','flow'].map(x=>x+'.md'),'estimates.json','flow.json'];
export const requirements=(text:string)=>new Set(text.match(/\bN?FR-\d+\b/g));
// Subtasks resolve to their parent, which carries the points.
const mainIssues=(text:string)=>new Set(text.match(/(?<![\w\/-])(EP-\d{3,}\/(ST|TK|BUG)|(TK|BUG))-\d{3,}(?!\d)/g));

export function validate(path:string, brief:string) {
  const files=new Map<string,string>();
  assert(lstatSync(path).isDirectory(),'Invalid output directory');
  const output=(name:string)=>{
    const file=join(path,name);
    assert(lstatSync(file).isFile(),'Expected regular file '+name);
    const text=read(file);
    assert(text.trim(),'Empty '+name);
    files.set(name,text);
    return text;
  };
  const missing=names.filter(name=>!lstatSync(join(path,name),{throwIfNoEntry:false}));
  assert(!missing.length,'AI ไม่ได้สร้างไฟล์ใน planning/: '+missing.join(', '));
  assert.equal(output('brief.md')===brief,true,'Brief changed during planning');
  for(const name of ['review','flow-review','verification']){
    const report=output(name+'.md');
    assert(report.split(/\r?\n/)[0].trim()==='PASS'&&!/\bFAIL\b/.test(report),'Review blocked: '+name);
  }
  for(const name of ['discovery','scope','epics','tasks','state','sprint','risks','preview'])output(name+'.md');
  const estimates=JSON.parse(output('estimates.json'));
  assert(Array.isArray(estimates)&&estimates.length,'No sprint estimates');
  const scheduled=new Set<string>(),listed=mainIssues(files.get('sprint.md')!);
  for(const group of estimates){
    assert(group&&typeof group==='object'&&!Array.isArray(group)&&Object.keys(group).length,'Invalid sprint');
    for(const id of Object.keys(group)){
      assert(/^(EP-\d{3,}\/(ST|TK|BUG)|(TK|BUG))-\d{3,}$/.test(id)&&!scheduled.has(id)&&listed.has(id),'Invalid or repeated issue '+id);
      scheduled.add(id);
    }
    assert(Object.values(group).every(x=>Number(x)>0),'Invalid estimate: main issues need more than 0 SP');
    checkCapacity(Object.values(group));
  }
  for(const id of listed)assert(scheduled.has(id),'Unestimated issue '+id+' in sprint.md');
  const ids=requirements(brief);
  assert(ids.size,'No FR or NFR IDs in brief.md');
  for(const name of ['prd','stories','tests']){
    const covered=requirements(output(name+'.md'));
    for(const id of ids)assert(covered.has(id),'Missing '+id+' in '+name);
  }
  assert(output('flow.md')===render(JSON.parse(output('flow.json'))),'Stale flow');
  return files;
}

if(import.meta.main){
  try{
    const [path,brief]=process.argv.slice(2);
    assert(path&&brief,'Usage: node validate.ts planning brief.md');
    validate(path,read(brief));
    console.log('Plan PASS');
  }catch(e){console.error(e instanceof Error?e.message:'Failed');process.exitCode=1}
}
