// Check a finished plan. The AI runs the same check in its workspace before it stops.
import assert from 'node:assert/strict';
import {lstatSync} from 'node:fs';
import {join} from 'node:path';
import {ceiling,checkCapacity} from './policy.ts';
import {read,render} from './workflow.ts';

const names=[...['brief','discovery','prd','scope','epics','stories','tests','tasks','sprint','risks','review','flow-review','verification','state','preview','flow'].map(x=>x+'.md'),'estimates.json','flow.json'];
export const requirements=(text:string)=>new Set(text.match(/\bN?FR-\d+\b/g));
// Subtasks resolve to their parent, which carries the points.
const mainIssues=(text:string)=>new Set(text.match(/(?<![\w\/-])(EP-\d{3,}\/(ST|TK|BUG)|(TK|BUG))-\d{3,}(?!\d)/g));
// "13 SP ต่อ Sprint", "13 SP/Sprint" "Sprint ละ 13 SP" or "งบ Sprint 13 SP" in the brief can only lower the ceiling.
export const budget=(brief:string)=>Math.min(ceiling,...[...brief.matchAll(/(\d+)\s*SP\s*(?:ต่อ|\/|per)\s*Sprint|Sprint\s*(?:ละ)?\s*(?:ไม่เกิน)?\s*(\d+)\s*SP/gi)].map(x=>Number(x[1]??x[2])));
const story=/EP-\d{3,}\/ST-\d{3,}(?!\d)/;
const acs=(text:string)=>text.match(/\bAC-\d+\b/g)??[];

// Follow each scheduled Story to its points, tests and dependencies.
function trace(stories:string,tests:string,estimates:Record<string,number>[]){
  const sections=new Map(stories.split(/^(?=#{1,6} )/m).flatMap(x=>{
    const id=x.split('\n')[0].match(story)?.[0];
    return id?[[id,x] as const]:[];
  }));
  // "EP-001/ST-001 AC-01, AC-02" counts for both AC, up to the next Story on the same line.
  const tested=new Set(tests.split('\n').flatMap(line=>line.split(/(?=EP-\d{3,}\/ST-\d{3,})/).flatMap(part=>{
    const id=part.match(story);
    return id?.index===0?acs(part).map(ac=>id[0]+' '+ac):[];
  })));
  const sprintOf=(id:string)=>estimates.findIndex(x=>Object.hasOwn(x,id));
  for(const [index,group] of estimates.entries())for(const [id,points] of Object.entries(group)){
    if(!story.test(id))continue;
    const text=sections.get(id);
    assert(text,'ไม่มีหัวข้อ '+id+' ใน stories.md');
    const found=new Set(acs(text));
    assert(found.size,id+' ไม่มี AC ใน stories.md');
    for(const ac of found)assert(tested.has(id+' '+ac),'ไม่มี Test ของ '+id+' '+ac+' ใน tests.md');
    const written=text.match(/^\W*แต้ม\W*(\d+)/m)?.[1];
    assert(!written||Number(written)===points,id+' มีแต้มใน stories.md '+written+' แต่ใน estimates.json '+points);
    for(const need of text.match(/^\W*ขึ้นกับ.*$/m)?.[0].match(new RegExp(story,'g'))??[])
      assert(sprintOf(need)>=0&&sprintOf(need)<=index,id+' ขึ้นกับ '+need+' ซึ่งไม่ได้อยู่ใน Sprint ก่อนหน้าหรือ Sprint เดียวกัน');
  }
}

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
    const total=checkCapacity(Object.values(group));
    assert(total<=budget(brief),'Sprint มี '+total+' SP เกินงบ '+budget(brief)+' SP ใน brief.md');
  }
  for(const id of listed)assert(scheduled.has(id),'Unestimated issue '+id+' in sprint.md');
  const ids=requirements(brief);
  assert(ids.size,'No FR or NFR IDs in brief.md');
  for(const name of ['prd','stories','tests']){
    const covered=requirements(output(name+'.md'));
    for(const id of ids)assert(covered.has(id),'Missing '+id+' in '+name);
  }
  trace(files.get('stories.md')!,files.get('tests.md')!,estimates);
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
