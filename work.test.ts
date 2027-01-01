import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {approve,inspect,list,next,parsePlan,startReview} from './work.ts';

function fixture(t:{after:(fn:()=>void)=>void}){
  const root=mkdtempSync(join(tmpdir(),'work-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const write=(path:string,text:string)=>{mkdirSync(dirname(join(root,path)),{recursive:true});writeFileSync(join(root,path),text)};
  const fill=(key:string,stage:string,edit=(s:string)=>s)=>{
    next(root,key);
    const path=join(root,'work',key,stage+'.md');
    const text=readFileSync(path,'utf8').replace(/(## คำถามค้าง\n)TODO/,'$1ไม่มี').replace(/^((?:- )?AC-\S+) TODO$/gm,stage==='review'?'$1 PASS · test ผ่าน':'$1 ตรวจได้')
      .replace('- AC: TODO','- AC: AC-01').replace('- แต้ม: TODO','- แต้ม: 3').replace('- Sprint: TODO','- Sprint: 1').replaceAll('TODO','เนื้อหา');
    writeFileSync(path,edit(text));
  };
  const pass=(key:string,gate:string)=>{
    const r=inspect(root,key);
    assert.equal(r.approve?.gate,gate,r.problems.join());
    return approve(root,key,gate,r.approve!.revision);
  };
  const planned=(key:string)=>{fill(key,'analysis');fill(key,'design');if(!/(TK|BUG)/.test(key))pass(key,'design');fill(key,'plan');return pass(key,'plan')};
  return {root,write,fill,pass,planned};
}
test('Epic to Story to Task closes back to the Epic',t=>{
  const {root,write,fill,pass,planned}=fixture(t);
  const task='EP-001/ST-001/TK-001';
  write('tickets/EP-001.md','จองห้อง AC-01');
  assert.deepEqual(planned('EP-001'),['tickets/EP-001/ST-001.md']);
  assert.match(readFileSync(join(root,'tickets/EP-001/ST-001.md'),'utf8'),/^AC-01 ตรวจได้$/m);
  assert.deepEqual(planned('EP-001/ST-001'),['tickets/'+task+'.md']);
  assert.deepEqual(planned(task),['work/'+task+'/TK-001.md']);
  assert.equal(inspect(root,task).state,'BUILD');
  assert.deepEqual(inspect(root,'EP-001').children,['EP-001/ST-001']);
  startReview(root,task);
  assert.equal(inspect(root,task).state,'REVIEW');
  fill(task,'review');pass(task,'review');
  for(const key of ['EP-001/ST-001','EP-001']){fill(key,'review');pass(key,'review')}
  assert.deepEqual(list(root).map(k=>inspect(root,k).state),['DONE','DONE','DONE']);
  write('tickets/EP-001/ST-001/BUG-001.md','พบหลังปล่อย');
  assert.deepEqual(inspect(root,'EP-001/ST-001').children,['EP-001/ST-001/BUG-001']);
});
test('open question, missing root cause and dropped AC stop the analysis',t=>{
  const {root,write,fill}=fixture(t);
  write('tickets/BUG-001.md','จองซ้อน AC-01 AC-02');
  fill('BUG-001','analysis');
  assert.match(inspect(root,'BUG-001').problems[0],/ขาด AC-02/);
  const path='work/BUG-001/analysis.md';
  const ok=readFileSync(join(root,path),'utf8').replace('AC-01 ตรวจได้','AC-01 ตรวจได้\nAC-02 ตรวจได้');
  write(path,ok.replace('## คำถามค้าง\nไม่มี','## คำถามค้าง\nใครยกเลิกได้'));
  assert.match(inspect(root,'BUG-001').problems[0],/คำถามค้าง/);
  write(path,ok.replace('## Root cause\nเนื้อหา','## Root cause\n'));
  assert.match(inspect(root,'BUG-001').problems[0],/Root cause/);
  write(path,ok);
  assert.equal(inspect(root,'BUG-001').state,'DESIGN');
});
test('an edit after approval needs a new approval',t=>{
  const {root,write,planned}=fixture(t);
  write('tickets/TK-001.md','งาน AC-01');
  planned('TK-001');
  write('tickets/TK-001.md','งานเปลี่ยน AC-01');
  const r=inspect(root,'TK-001');
  assert.equal(r.state,'PLAN');
  assert.match(r.problems[0],/อนุมัติใหม่/);
  assert.throws(()=>approve(root,'TK-001','plan','000000000000'),/revision/);
});
test('review needs evidence for every AC',t=>{
  const {root,write,fill,planned}=fixture(t);
  write('tickets/TK-001.md','งาน AC-01');
  planned('TK-001');startReview(root,'TK-001');
  fill('TK-001','review',s=>s.replace('PASS','FAIL'));
  assert.match(inspect(root,'TK-001').problems[0],/AC-01/);
});
test('plan rejects bad dependency, uncovered AC and 22 SP',t=>{
  const story=(id:string,sp:number,needs='ไม่มี')=>`## ${id} ชื่อ\n- งาน: x\n- AC: AC-01\n- แต้ม: ${sp}\n- Sprint: 1\n- ขึ้นกับ: ${needs}\n`;
  assert.equal(parsePlan('EP',story('ST-001',13)+story('ST-002',8,'ST-001')).length,2);
  assert.throws(()=>parsePlan('EP',story('ST-001',13)+story('ST-002',9)),/21 SP/);
  assert.throws(()=>parsePlan('EP',story('ST-001',1,'ST-002')),/ขึ้นกับ/);
  const {root,write,fill,pass}=fixture(t);
  write('tickets/TK-001.md','งาน AC-01');
  fill('TK-001','analysis',s=>s.replace('AC-01 ตรวจได้','AC-01 ตรวจได้\nAC-02 ตรวจได้'));
  fill('TK-001','design');fill('TK-001','plan');
  assert.match(inspect(root,'TK-001').problems[0],/ไม่ครอบคลุม AC-02/);
});
test('rejects unsafe keys and non-interactive approval',t=>{
  const {root,write}=fixture(t);
  for(const key of ['../x','ST-001','EP-001/../TK-001',''])assert.throws(()=>inspect(root,key),/รหัส/);
  write('tickets/TK-001.md','x');
  const r=spawnSync(process.execPath,[join(import.meta.dirname,'work.ts'),'approve','TK-001','design','x'],{cwd:root,encoding:'utf8'});
  assert.equal(r.status,1);assert.match(r.stderr,/ให้คนรัน/);
  assert(!existsSync(join(root,'work')));
});
