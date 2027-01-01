import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cpSync,existsSync,mkdirSync,mkdtempSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {plan} from './planner.ts';
import {read} from './workflow.ts';
import {budget} from './validate.ts';

function fixture(t:{after:(fn:()=>void)=>void}){
  const root=mkdtempSync(join(tmpdir(),'planner-test-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  for(const path of ['.agents','workflow.ts','policy.ts','validate.ts','demo.json','booking.json']) cpSync(path,join(root,path),{recursive:true});
  writeFileSync(join(root,'brief.md'),'FR-11 เจ้าของตรวจใบเสนอราคา');
  return root;
}
function fakeAgent(cwd:string){
  for(const file of ['demo.json','booking.json','runs'])assert(!existsSync(join(cwd,file)));
  const write=(name:string,data:string)=>writeFileSync(join(cwd,'planning',name),data);
  for(const name of ['discovery','prd','scope','epics','stories','tests','tasks','state','sprint','risks','preview'])write(name+'.md','FR-11 ตรวจใบเสนอราคา');
  for(const name of ['verification','review','flow-review'])write(name+'.md','PASS\nFR-11');
  write('sprint.md','EP-001/ST-001');
  write('stories.md','## EP-001/ST-001 ตรวจ\nFR-11\nAC-01 ผ่าน\nAC-02 ไม่ผ่าน\nขึ้นกับ: ไม่มี\nแต้ม: 21');
  write('tests.md','|TC-001|EP-001/ST-001 AC-01, AC-02|FR-11|');
  write('estimates.json','[{"EP-001/ST-001":21}]');
  write('flow.json',JSON.stringify({
    start:'submit',nodes:{submit:['ตรวจใบเสนอราคา',{ok:'approved',no:'rejected'}],approved:['ผ่าน',{}],rejected:['ไม่ผ่าน',{}]},
    cases:{success:[['ok'],'approved'],fail:[['no'],'rejected']}
  }));
  const early=spawnSync(process.execPath,['validate.ts','planning','brief.md'],{cwd,encoding:'utf8'});
  assert.match(early.stderr,/ไม่ได้สร้างไฟล์ใน planning\/: flow\.md/);
  for(const mode of ['build','check']){
    const proc=spawnSync(process.execPath,['main.ts','flow',mode,'planning/flow.json','planning/flow.md'],{cwd});
    assert.equal(proc.status,0,proc.stderr.toString());
  }
}
test('isolates a Thai brief and checks the generated flow',t=>{
  const root=fixture(t);
  plan(root,fakeAgent);
  assert.equal(read(join(root,'planning/preview.md')),'FR-11 ตรวจใบเสนอราคา');
});
test('the AI can run the real checker, and a silent AI is named as the cause',t=>{
  const root=fixture(t);
  assert.throws(()=>plan(root,()=>{}),/AI ไม่ได้สร้างไฟล์ใน planning\/: discovery\.md, prd\.md/);
  plan(root,cwd=>{
    fakeAgent(cwd);
    const r=spawnSync(process.execPath,['validate.ts','planning','brief.md'],{cwd,encoding:'utf8'});
    assert.match(r.stdout,/Plan PASS/,r.stderr);
  });
});
test('rejects whitespace before running an agent',t=>{
  const root=fixture(t);
  writeFileSync(join(root,'brief.md'),' \n');
  assert.throws(()=>plan(root,()=>assert.fail('unexpected runner')),/Empty brief/);
  assert(!existsSync(join(root,'planning')));
});
test('leaves prior files unchanged',t=>{
  const root=fixture(t);
  mkdirSync(join(root,'planning'));
  const file=join(root,'planning/state.md');
  writeFileSync(file,'เดิม');
  assert.throws(()=>plan(root,()=>assert.fail('unexpected runner')),/Existing planning/);
  assert.equal(read(file),'เดิม');
});
for(const [file,value,reason] of [['review.md','FAIL','Review blocked'],['tests.md','FR-110','Missing FR-11'],['flow.md','changed','Stale flow']]){
  test('rejects invalid '+file,t=>{
    const root=fixture(t);
    assert.throws(()=>plan(root,cwd=>{
      fakeAgent(cwd);
      writeFileSync(join(cwd,'planning',file),value);
    }),new RegExp(reason));
    assert(!existsSync(join(root,'planning')));
  });
}

test('blocks plans exceeding sprint limit',t=>{
  const root=fixture(t);
  assert.throws(()=>plan(root,w=>{
    fakeAgent(w);
    writeFileSync(join(w,'planning','estimates.json'),'[{"EP-001/ST-001":22}]');
  }),/exceeds 21/);
  assert(!existsSync(join(root,'planning')));
});

test('requires FR or NFR IDs before using AI quota',t=>{
  const root=fixture(t);
  writeFileSync(join(root,'brief.md'),'ทำเว็บจองห้อง');
  assert.throws(()=>plan(root,()=>assert.fail('unexpected runner')),/No FR or NFR/);
});
test('explains missing skills before using AI quota',t=>{
  const root=fixture(t);
  rmSync(join(root,'.agents'),{recursive:true});
  assert.throws(()=>plan(root,()=>assert.fail('unexpected runner')),/Missing \.agents\/skills\/agile-orchestrator/);
});
for(const [name,file,value,reason] of [
  ['zero points','estimates.json','[{"EP-001/ST-001":0}]','Invalid estimate'],
  ['a scheduled story without points','sprint.md','EP-001/ST-001 EP-001/ST-002','Unestimated issue EP-001/ST-002'],
  ['an AC without a test','tests.md','|TC-001|EP-001/ST-001 AC-01|FR-11|EP-001/ST-002 AC-02|','ไม่มี Test ของ EP-001/ST-001 AC-02'],
  ['different points in stories','stories.md','## EP-001/ST-001\nFR-11\nAC-01\n**แต้ม:** 5','มีแต้มใน stories.md 5'],
  ['a story without points','stories.md','## EP-001/ST-001\nFR-11\nAC-01','EP-001/ST-001 ไม่มีบรรทัด แต้ม:'],
  ['a dependency that is not scheduled','stories.md','## EP-001/ST-001\nFR-11\nAC-01\nขึ้นกับ: EP-001/ST-009','ขึ้นกับ EP-001/ST-009'],
  ['a scheduled story that is not written','stories.md','FR-11','ไม่มีหัวข้อ EP-001/ST-001'],
  ['a partial issue ID match','sprint.md','EP-001/ST-0011','Invalid or repeated issue EP-001/ST-001']
]){
  test('rejects '+name,t=>{
    const root=fixture(t);
    assert.throws(()=>plan(root,cwd=>{
      fakeAgent(cwd);
      writeFileSync(join(cwd,'planning',file),value);
    }),new RegExp(reason));
  });
}
test('accepts subtasks listed under an estimated story',t=>{
  const root=fixture(t);
  plan(root,cwd=>{
    fakeAgent(cwd);
    writeFileSync(join(cwd,'planning/sprint.md'),'EP-001/ST-001 → EP-001/ST-001/TK-001');
  });
  assert(existsSync(join(root,'planning')));
});
test('keeps a rejected plan for inspection',t=>{
  const root=fixture(t);
  assert.throws(()=>plan(root,cwd=>{
    fakeAgent(cwd);
    writeFileSync(join(cwd,'planning/review.md'),'FAIL\nเหตุผล');
  }),/Review blocked: review[\s\S]*planning-failed/);
  assert(!existsSync(join(root,'planning')));
  const [id]=readdirSync(join(root,'planning-failed'));
  assert.equal(read(join(root,'planning-failed',id,'review.md')),'FAIL\nเหตุผล');
});
test('a brief can lower the sprint budget but never raise it',t=>{
  assert.deepEqual(['ไม่เกิน 13 SP ต่อ Sprint','13 SP/Sprint','Sprint ละไม่เกิน 13 SP','งบ Sprint 13 SP ไม่เกิน 21 SP','งบ Sprint: 13 SP','งบต่อ Sprint คือ 13 SP','13 แต้มต่อ Sprint','13 story points per sprint','สปรินต์ละ 13 SP','40 SP ต่อ Sprint','FR-11'].map(budget),[13,13,13,13,13,13,13,13,13,21,21]);
  assert.throws(()=>budget('งบ Sprint ... SP ไม่เกิน 21 SP'),/อ่านงบ Sprint/);
  const root=fixture(t);
  writeFileSync(join(root,'brief.md'),'FR-11 งบ 13 SP ต่อ Sprint');
  assert.throws(()=>plan(root,fakeAgent),/Sprint มี 21 SP เกินงบ 13 SP/);
});
test('a story comes after the story it depends on, also within one sprint',t=>{
  const root=fixture(t);
  const write=(ids:string)=>(cwd:string)=>{
    fakeAgent(cwd);
    const put=(name:string,data:string)=>writeFileSync(join(cwd,'planning',name),data);
    put('sprint.md','EP-001/ST-001 EP-001/ST-002');
    put('stories.md','## EP-001/ST-001\nFR-11\nAC-01\nขึ้นกับ: EP-001/ST-002\nแต้ม: 1\n## EP-001/ST-002\nAC-01\nแต้ม: 1');
    put('tests.md','FR-11 EP-001/ST-001 AC-01 EP-001/ST-002 AC-01');
    put('estimates.json',ids);
  };
  assert.throws(()=>plan(root,write('[{"EP-001/ST-001":1,"EP-001/ST-002":1}]')),/ไม่ได้อยู่ก่อนหน้า/);
  plan(root,write('[{"EP-001/ST-002":1,"EP-001/ST-001":1}]'));
});
