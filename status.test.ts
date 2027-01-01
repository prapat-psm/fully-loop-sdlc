import {test,type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,rmSync,writeFileSync,readdirSync,readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {status} from './status.ts';
import {render,type Flow} from './workflow.ts';

function workspace(t:TestContext){
  const root=mkdtempSync(join(tmpdir(),'fl-status-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const put=(file:string,value:string)=>writeFileSync(join(root,file),value);
  const check=(code:string)=>assert.equal(status(root).split(' ')[0],code);
  return {root,put,check};
}
test('initial states are read-only',t=>{
  const {root,put,check}=workspace(t);
  check('MISSING_BRIEF');
  put('brief.md',' \n');check('EMPTY_BRIEF');
  put('brief.md','FR-1');check('NO_PLAN');
  assert.deepEqual(readdirSync(root),['brief.md']);
});
test('detects incomplete plan, changes and blocked review without exposing contents',t=>{
  const {root,put,check}=workspace(t);
  put('brief.md','FR-1');
  mkdirSync(join(root,'planning'));
  check('INCOMPLETE');
  put('planning/brief.md','FR-2');check('STALE_BRIEF');
  put('planning/brief.md','FR-1');
  put('planning/review.md','PASS\nFAIL private-data');check('BLOCKED_REVIEW');
  assert(!status(root).includes('private-data'));
});
test('read-only CLI validates plan contents before offering human review',t=>{
  const {root,put,check}=workspace(t);
  mkdirSync(join(root,'planning'));
  put('brief.md','FR-1');
  for (const name of ['brief','discovery','prd','scope','epics','stories','tests','tasks','state','risks','preview'])put('planning/'+name+'.md','FR-1');
  for (const name of ['review','flow-review','verification'])put('planning/'+name+'.md','PASS');
  put('planning/stories.md','## EP-001/ST-001\nFR-1\nAC-01\nแต้ม: 21');
  put('planning/tests.md','|TC-001|EP-001/ST-001 AC-01|FR-1|');
  put('planning/sprint.md','EP-001/ST-001');
  put('planning/estimates.json','[{"EP-001/ST-001":21}]');
  const flow:Flow={start:'choose',nodes:{choose:['เลือก',{yes:'ok',no:'reject'}],ok:['ตกลง',{}],reject:['ไม่ตกลง',{}]},cases:{success:[['yes'],'ok'],fail:[['no'],'reject']}};
  put('planning/flow.json',JSON.stringify(flow));check('INCOMPLETE');
  put('planning/flow.md',render(flow));
  const before=()=>readdirSync(join(root,'planning')).map(name=>[name,readFileSync(join(root,'planning',name),'utf8')]);
  const initial=before();
  const run=spawnSync(process.execPath,[resolve('status.ts')],{cwd:root,encoding:'utf8'});
  assert.equal(run.status,0,run.stderr);
  assert.match(run.stdout,/^READY_FOR_REVIEW/);
  assert.deepEqual(before(),initial);
  put('planning/estimates.json','[{"EP-001/ST-001":22}]');check('INCOMPLETE');
});
