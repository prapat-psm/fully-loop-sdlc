import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cpSync,existsSync,mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {plan} from './planner.ts';
import {read} from './workflow.ts';

function fixture(t:{after:(fn:()=>void)=>void}){
  const root=mkdtempSync(join(tmpdir(),'planner-test-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  for(const path of ['.agents','workflow.ts','policy.ts','demo.json','booking.json']) cpSync(path,join(root,path),{recursive:true});
  writeFileSync(join(root,'brief.md'),'FR-11 เจ้าของตรวจใบเสนอราคา');
  return root;
}
function fakeCodex(cwd:string){
  for(const file of ['demo.json','booking.json','runs'])assert(!existsSync(join(cwd,file)));
  const write=(name:string,data:string)=>writeFileSync(join(cwd,'planning',name),data);
  for(const name of ['discovery','prd','scope','epics','stories','tests','tasks','state','sprint','risks','preview'])write(name+'.md','FR-11 ตรวจใบเสนอราคา');
  for(const name of ['verification','review','flow-review'])write(name+'.md','PASS\nFR-11');
  write('sprint.md','EP-001/ST-001');
  write('estimates.json','[{"EP-001/ST-001":21}]');
  write('flow.json',JSON.stringify({
    start:'submit',nodes:{submit:['ตรวจใบเสนอราคา',{ok:'approved',no:'rejected'}],approved:['ผ่าน',{}],rejected:['ไม่ผ่าน',{}]},
    cases:{success:[['ok'],'approved'],fail:[['no'],'rejected']}
  }));
  for(const mode of ['build','check']){
    const proc=spawnSync(process.execPath,['main.ts','flow',mode,'planning/flow.json','planning/flow.md'],{cwd});
    assert.equal(proc.status,0,proc.stderr.toString());
  }
}
test('isolates a Thai brief and checks the generated flow',t=>{
  const root=fixture(t);
  plan(root,fakeCodex);
  assert.equal(read(join(root,'planning/preview.md')),'FR-11 ตรวจใบเสนอราคา');
});
test('rejects whitespace before running Codex',t=>{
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
      fakeCodex(cwd);
      writeFileSync(join(cwd,'planning',file),value);
    }),new RegExp(reason));
    assert(!existsSync(join(root,'planning')));
  });
}

test('blocks plans exceeding sprint limit',t=>{
  const root=fixture(t);
  assert.throws(()=>plan(root,w=>{
    fakeCodex(w);
    writeFileSync(join(w,'planning','estimates.json'),'[{"EP-001/ST-001":22}]');
  }),/exceeds 21/);
  assert(!existsSync(join(root,'planning')));
});
