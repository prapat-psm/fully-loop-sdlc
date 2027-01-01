import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {approve,bug,create,done,handoff,inspect,list,next,note,parsePlan,refresh,startReview} from './work.ts';

function fixture(t:{after:(fn:()=>void)=>void}){
  const root=mkdtempSync(join(tmpdir(),'work-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const write=(path:string,text:string)=>{mkdirSync(dirname(join(root,path)),{recursive:true});writeFileSync(join(root,path),text)};
  const fill=(key:string,stage:string,edit=(s:string)=>s)=>{
    next(root,key);
    const path=join(root,'work',key,stage+'.md');
    const text=readFileSync(path,'utf8').replace(/(## คำถามค้าง\n)TODO/,'$1ไม่มี').replace(/^((?:- )?AC-\S+) TODO$/gm,stage==='review'?'$1 PASS · test ผ่าน':'$1 ตรวจได้')
      .replace('- AC: TODO','- AC: AC-01').replace('- แต้ม: TODO','- แต้ม: 3').replace('- Sprint: TODO','- Sprint: 1').replace('flowchart LR\n  TODO','flowchart LR\n  a --> b').replace('## Root cause\nTODO','## Root cause\nเนื้อหา src/a.ts:1').replaceAll('TODO','เนื้อหา');
    writeFileSync(path,edit(text));
  };
  const pass=(key:string,gate:string)=>{
    const r=inspect(root,key);
    assert.equal(r.approve?.gate,gate,r.problems.join());
    return approve(root,key,gate,r.approve!.revision);
  };
  const planned=(key:string)=>{fill(key,'spec');fill(key,'design');fill(key,'diagram');if(!/(TK|BUG)/.test(key))pass(key,'design');fill(key,'plan');return pass(key,'plan')};
  return {root,write,fill,pass,planned};
}
test('Epic to Story to Task closes back to the Epic',async t=>{
  const {root,write,fill,pass,planned}=fixture(t);
  const task='EP-001/ST-001/TK-001';
  write('work/EP-001/ticket.md','จองห้อง AC-01');
  assert.deepEqual(planned('EP-001'),['work/EP-001/ST-001/ticket.md']);
  assert.match(readFileSync(join(root,'work/EP-001/ST-001/ticket.md'),'utf8'),/^AC-01 ตรวจได้$/m);
  assert.deepEqual(planned('EP-001/ST-001'),['work/'+task+'/ticket.md']);
  assert.deepEqual(planned(task),['work/'+task+'/TK-001.md']);
  assert.equal(inspect(root,task).state,'BUILD');
  assert.deepEqual(inspect(root,'EP-001').children,['EP-001/ST-001']);
  await assert.rejects(()=>startReview(root,task),/SUB-01/);
  done(root,task,'SUB-01','test 1/1');
  await startReview(root,task);
  assert.equal(inspect(root,task).state,'REVIEW');
  fill(task,'review');pass(task,'review');
  for(const key of ['EP-001/ST-001','EP-001']){fill(key,'review');pass(key,'review')}
  assert.deepEqual(list(root).map(k=>inspect(root,k).state),['DONE','DONE','DONE']);
  write('work/EP-001/ST-001/BUG-001/ticket.md','พบหลังปล่อย');
  assert.deepEqual(inspect(root,'EP-001/ST-001').children,['EP-001/ST-001/BUG-001']);
});
test('open question, missing root cause and dropped AC stop the spec',t=>{
  const {root,write,fill}=fixture(t);
  write('work/BUG-001/ticket.md','จองซ้อน AC-01 AC-02');
  fill('BUG-001','spec');
  assert.match(inspect(root,'BUG-001').problems[0],/ขาด AC-02/);
  const path='work/BUG-001/spec.md';
  const ok=readFileSync(join(root,path),'utf8').replace('AC-01 ตรวจได้','AC-01 ตรวจได้\nAC-02 ตรวจได้');
  write(path,ok.replace('## คำถามค้าง\nไม่มี','## คำถามค้าง\nใครยกเลิกได้'));
  assert.match(inspect(root,'BUG-001').problems[0],/คำถามค้าง/);
  write(path,ok.replace('## Root cause\nเนื้อหา src/a.ts:1','## Root cause\n'));
  assert.match(inspect(root,'BUG-001').problems[0],/Root cause/);
  write(path,ok.replace(' src/a.ts:1',''));
  assert.match(inspect(root,'BUG-001').problems[0],/ไฟล์:บรรทัด/);
  write(path,ok);
  assert.equal(inspect(root,'BUG-001').state,'DESIGN');
});
test('an edit after approval needs a new approval',t=>{
  const {root,write,planned}=fixture(t);
  write('work/TK-001/ticket.md','งาน AC-01');
  planned('TK-001');
  write('work/TK-001/ticket.md','งานเปลี่ยน AC-01');
  const r=inspect(root,'TK-001');
  assert.equal(r.state,'PLAN');
  assert.match(r.problems[0],/อนุมัติใหม่/);
  assert.throws(()=>approve(root,'TK-001','plan','000000000000'),/revision/);
});
test('review needs evidence for every AC',async t=>{
  const {root,write,fill,planned}=fixture(t);
  write('work/TK-001/ticket.md','งาน AC-01');
  planned('TK-001');done(root,'TK-001','SUB-01','ผ่าน');await startReview(root,'TK-001');
  fill('TK-001','review',s=>s.replace('PASS','FAIL'));
  assert.match(inspect(root,'TK-001').problems[0],/AC-01/);
});
test('plan rejects bad dependency, uncovered AC and 22 SP',t=>{
  const story=(id:string,sp:number,needs='ไม่มี')=>`## ${id} ชื่อ\n- งาน: x\n- AC: AC-01\n- แต้ม: ${sp}\n- Sprint: 1\n- ขึ้นกับ: ${needs}\n`;
  assert.equal(parsePlan('EP',story('ST-001',13)+story('ST-002',8,'ST-001')).length,2);
  assert.throws(()=>parsePlan('EP',story('ST-001',13)+story('ST-002',9)),/21 SP/);
  assert.throws(()=>parsePlan('EP',story('ST-001',1,'ST-002')),/ขึ้นกับ/);
  const {root,write,fill,pass}=fixture(t);
  write('work/TK-001/ticket.md','งาน AC-01');
  fill('TK-001','spec',s=>s.replace('AC-01 ตรวจได้','AC-01 ตรวจได้\nAC-02 ตรวจได้'));
  fill('TK-001','design');fill('TK-001','diagram');fill('TK-001','plan');
  assert.match(inspect(root,'TK-001').problems[0],/ไม่ครอบคลุม AC-02/);
});
test('rejects unsafe keys and non-interactive approval',t=>{
  const {root,write}=fixture(t);
  for(const key of ['../x','ST-001','EP-001/../TK-001',''])assert.throws(()=>inspect(root,key),/รหัส/);
  write('work/TK-001/ticket.md','x');
  const r=spawnSync(process.execPath,[join(import.meta.dirname,'work.ts'),'approve','TK-001','design','x'],{cwd:root,encoding:'utf8'});
  assert.equal(r.status,1);assert.match(r.stderr,/ให้คนรัน/);
  assert(!existsSync(join(root,'work/TK-001/state.json')));
});
test('a bug found on the way keeps the Story open, and history reaches status, wiki and handoff',t=>{
  const {root,write,planned}=fixture(t);
  write('work/EP-001/ticket.md','# EP-001 จองห้อง | A\nAC-01');
  planned('EP-001');planned('EP-001/ST-001');
  const task='EP-001/ST-001/TK-001';
  planned(task);
  assert.equal(bug(root,task,'จองซ้อน'),'EP-001/ST-001/BUG-001');
  assert.equal(bug(root,task,'เวลาผิด'),'EP-001/ST-001/BUG-002');
  assert(inspect(root,'EP-001/ST-001').children!.includes('EP-001/ST-001/BUG-002'));
  note(root,task,'ใช้ฐานข้อมูลจำลอง');
  refresh(root);
  const read=(path:string)=>readFileSync(join(root,path),'utf8');
  assert.match(read('work/'+task+'/status.md'),/BUILD\*\* · 0\/1 SUB[\s\S]*พบ EP-001\/ST-001\/BUG-001/);
  assert.match(read('wiki/README.md'),/\.\.\/work\/EP-001\/status\.md\)\|จองห้อง \\\| A\|CHILDREN/);
  assert.match(read('wiki/knowledge.md'),/Root cause/);
  assert.match(read(handoff(root,task)),/- \[ \] SUB-01[\s\S]*ใช้ฐานข้อมูลจำลอง/);
  assert.match(read(handoff(root,task)),/BUG-002 · SPEC/);
  assert.match(read(handoff(root,'EP-001')),/BUG-001 · SPEC/);
});
test('a re-approved plan must be built again',async t=>{
  const {root,write,planned}=fixture(t);
  write('work/TK-001/ticket.md','งาน AC-01');
  planned('TK-001');done(root,'TK-001','SUB-01','ผ่าน');
  const plan=readFileSync(join(root,'work/TK-001/plan.md'),'utf8');
  write('work/TK-001/plan.md',plan+'\n');
  approve(root,'TK-001','plan',inspect(root,'TK-001').approve!.revision);
  await assert.rejects(()=>startReview(root,'TK-001'),/SUB-01/);
});
test('opens the next number of each type and rejects a missing or wrong parent',t=>{
  const {root}=fixture(t);
  assert.equal(create(root,'EP','จองห้อง'),'EP-001');
  assert.equal(create(root,'EP','รายงาน'),'EP-002');
  assert.equal(create(root,'EP-001/ST','ดูเวลาว่าง'),'EP-001/ST-001');
  assert.equal(create(root,'EP-001/ST-001/TK','ตาราง'),'EP-001/ST-001/TK-001');
  assert.equal(create(root,'TK','แก้ Header'),'TK-001');
  assert.match(readFileSync(join(root,'work/EP-002/ticket.md'),'utf8'),/^# EP-002 รายงาน\n/);
  for(const place of ['ST','EP-009/ST','EP-001/EP','../EP','X'])assert.throws(()=>create(root,place,'x'),place);
  assert.throws(()=>create(root,'EP',' '),/ชื่องาน/);
});
