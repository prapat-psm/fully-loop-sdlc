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
// Reads "13 SP ต่อ Sprint", "งบ Sprint: 13 SP", "สปรินต์ละ 13 แต้ม" and similar. A brief can only lower the ceiling.
const unit='(?:SP|แต้ม|(?:story )?points?)',sprint='(?:Sprint|สปรินต์|สปรินท์)';
const amounts=new RegExp('(\\d+)\\s*'+unit+'\\s*(?:ต่อ|/|per)\\s*'+sprint+'|'+sprint+'\\s*(?:ละ|ไม่เกิน|คือ|:|=|\\s)*(\\d+)\\s*'+unit,'gi');
export function budget(brief:string){
  const found=[...brief.matchAll(amounts)].map(x=>Number(x[1]??x[2]));
  const unread=brief.split('\n').find(x=>/งบ|budget/i.test(x)&&new RegExp(sprint,'i').test(x)&&new RegExp(unit,'i').test(x)&&!x.match(amounts));
  assert(!unread,'อ่านงบ Sprint ใน brief.md ไม่ได้ ให้เขียนแบบ "งบ Sprint 13 SP"');
  return Math.min(ceiling,...found);
}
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
    const order=Object.keys(group);
    for(const need of text.match(/^\W*ขึ้นกับ.*$/m)?.[0].match(new RegExp(story,'g'))??[]){
      const at=sprintOf(need);
      assert(at>=0&&(at<index||at===index&&order.indexOf(need)<order.indexOf(id)),id+' ขึ้นกับ '+need+' ซึ่งไม่ได้อยู่ก่อนหน้าใน estimates.json');
    }
    const written=text.match(/^\W*แต้ม\W*(\d+)/m)?.[1];
    assert(written,id+' ไม่มีบรรทัด แต้ม: ใน stories.md');
    assert(Number(written)===points,id+' มีแต้มใน stories.md '+written+' แต่ใน estimates.json '+points);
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
  const limit=budget(brief);
  const scheduled=new Set<string>(),listed=mainIssues(files.get('sprint.md')!);
  for(const group of estimates){
    assert(group&&typeof group==='object'&&!Array.isArray(group)&&Object.keys(group).length,'Invalid sprint');
    for(const id of Object.keys(group)){
      assert(/^(EP-\d{3,}\/(ST|TK|BUG)|(TK|BUG))-\d{3,}$/.test(id)&&!scheduled.has(id)&&listed.has(id),'Invalid or repeated issue '+id);
      scheduled.add(id);
    }
    assert(Object.values(group).every(x=>Number(x)>0),'Invalid estimate: main issues need more than 0 SP');
    const total=checkCapacity(Object.values(group));
    assert(total<=limit,'Sprint มี '+total+' SP เกินงบ '+limit+' SP');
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
    const text=read(brief);
    validate(path,text);
    console.log('Plan PASS · งบที่ใช้ตรวจ '+budget(text)+' SP ต่อ Sprint');
  }catch(e){console.error(e instanceof Error?e.message:'Failed');process.exitCode=1}
}
