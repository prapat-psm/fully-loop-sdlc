import {test} from 'node:test';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {approve,bug,create,done,find,handoff,inspect,list,next,note,parsePlan,refresh,startReview,warnings} from './work.ts';

function fixture(t:{after:(fn:()=>void)=>void}){
  const root=mkdtempSync(join(tmpdir(),'work-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const write=(path:string,text:string)=>{mkdirSync(dirname(join(root,path)),{recursive:true});writeFileSync(join(root,path),text)};
  const fill=(key:string,stage:string,edit=(s:string)=>s)=>{
    next(root,key);
    const path=join(root,'work',key,stage+'.md');
    const text=readFileSync(path,'utf8').replace(/(## คำถามค้าง\n)TODO/,'$1ไม่มี').replace(/^(- (?:Happy case|API ล่มหรือ timeout|HTTP 40x|HTTP 50x|Edge case): )TODO$/gm,'$1ตอบถูก → AC-01').replace(/^((?:- )?AC-\S+) TODO$/gm,stage==='review'?'$1 PASS · test ผ่าน':'$1 ตรวจได้')
      .replace('- AC: TODO','- AC: AC-01').replace('- Sprint: TODO','- Sprint: 1').replace('flowchart LR\n  TODO','flowchart LR\n  a --> b').replace('## Root cause\nTODO','## Root cause\nเนื้อหา src/a.ts:1').replaceAll('TODO','เนื้อหา');
    writeFileSync(path,edit(text));
  };
  const pass=(key:string,gate:string)=>{
    const r=inspect(root,key);
    assert.equal(r.approve?.gate,gate,r.problems.join());
    return approve(root,key,gate,r.approve!.revision,'อนุมัติ');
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
  assert.throws(()=>approve(root,'TK-001','plan','000000000000','อนุมัติ'),/revision/);
});
test('review needs evidence for every AC',async t=>{
  const {root,write,fill,planned}=fixture(t);
  write('work/TK-001/ticket.md','งาน AC-01');
  planned('TK-001');done(root,'TK-001','SUB-01','ผ่าน');await startReview(root,'TK-001');
  fill('TK-001','review',s=>s.replace('PASS','FAIL'));
  assert.match(inspect(root,'TK-001').problems[0],/AC-01/);
});
test('plan rejects bad dependency and uncovered AC',t=>{
  const story=(id:string,needs='ไม่มี')=>`## ${id} ชื่อ\n- งาน: x\n- AC: AC-01\n- Sprint: 1\n- ขึ้นกับ: ${needs}\n`;
  assert.equal(parsePlan('EP',story('ST-001')+story('ST-002','ST-001')).length,2);
  assert.throws(()=>parsePlan('EP',story('ST-001','ST-002')),/ขึ้นกับ/);
  assert.throws(()=>parsePlan('EP',story('ST-001').replace('Sprint: 1','Sprint: x')),/Sprint/);
  const {root,write,fill}=fixture(t);
  write('work/TK-001/ticket.md','งาน AC-01');
  fill('TK-001','spec',s=>s.replace('AC-01 ตรวจได้','AC-01 ตรวจได้\nAC-02 ตรวจได้'));
  fill('TK-001','design');fill('TK-001','diagram');fill('TK-001','plan');
  assert.match(inspect(root,'TK-001').problems[0],/ไม่ครอบคลุม AC-02/);
});
test('rejects unsafe keys',t=>{
  const {root}=fixture(t);
  for(const key of ['../x','ST-001','EP-001/../TK-001',''])assert.throws(()=>inspect(root,key),/รหัส/);
});
test('the AI shows the whole plan, then records the reply the owner gave in chat',t=>{
  const {root,write,fill}=fixture(t);
  write('work/TK-001/ticket.md','AC-01');
  for(const stage of ['spec','design','diagram','plan'])fill('TK-001',stage);
  const cli=(...args:string[])=>spawnSync(process.execPath,[join(import.meta.dirname,'work.ts'),...args],{cwd:root,encoding:'utf8'});
  const shown=cli('next','TK-001').stdout;
  assert.match(shown,/แผนมีทั้งหมด 1 งานย่อย[\s\S]*\|1\|SUB-01 [\s\S]*หยุดรอ/);
  const revision=inspect(root,'TK-001').approve!.revision;
  assert.match(cli('approve','TK-001','plan',revision).stderr,/คำตอบของเจ้าของงาน/);
  assert.equal(inspect(root,'TK-001').state,'PLAN');
  cli('approve','TK-001','plan',revision,'โอเค','ทำต่อ');
  assert.equal(inspect(root,'TK-001').state,'BUILD');
  assert.match(readFileSync(join(root,'work/TK-001/state.json'),'utf8'),/เจ้าของงาน: \\"โอเค ทำต่อ\\"/);
});
test('every spec decides the happy, failing API, 40x, 50x and edge cases',t=>{
  const {root,write,fill}=fixture(t);
  write('work/EP-001/ticket.md','AC-01');
  fill('EP-001','spec');
  const path='work/EP-001/spec.md',ok=readFileSync(join(root,path),'utf8');
  const problem=(from:string|RegExp,to:string)=>{write(path,ok.replace(from,to));return inspect(root,'EP-001').problems[0]};
  assert.match(problem(/^- HTTP 50x.*\n/m,''),/HTTP 50x/);
  assert.match(problem(/^- HTTP 40x.*$/m,'- HTTP 40x: ไม่มี'),/HTTP 40x/);
  assert.match(problem(/^- Happy case.*$/m,'- Happy case: ไม่มี เพราะ ไม่ทราบ'),/Happy case/);
  assert.match(problem(/^- Edge case.*$/m,'- Edge case: ว่าง → AC-09'),/AC-09/);
  write(path,ok.replace(/^- HTTP 50x.*$/m,'- HTTP 50x: ไม่มี เพราะไม่เรียก API'));
  assert.equal(inspect(root,'EP-001').state,'DESIGN');
});
test('work approved before a rule was added stays approved',t=>{
  const {root,write,planned}=fixture(t);
  write('work/TK-001/ticket.md','AC-01');
  planned('TK-001');
  const path=join(root,'work/TK-001/spec.md'),state=join(root,'work/TK-001/state.json');
  const old=readFileSync(path,'utf8').replace(/## กรณีที่ต้องรองรับ[\s\S]*(?=## คำถามค้าง)/,'');
  writeFileSync(path,old);
  assert.equal(inspect(root,'TK-001').state,'SPEC');
  const texts=['ticket','spec','design','diagram','plan'].map(x=>readFileSync(join(root,'work/TK-001',x+'.md'),'utf8'));
  const revision=createHash('sha256').update(JSON.stringify(['TK-001',...texts])).digest('hex').slice(0,12);
  writeFileSync(state,JSON.stringify({approvals:{plan:revision},done:{},history:[]}));
  assert.equal(inspect(root,'TK-001').state,'BUILD');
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
  approve(root,'TK-001','plan',inspect(root,'TK-001').approve!.revision,'ทำต่อ');
  await assert.rejects(()=>startReview(root,'TK-001'),/SUB-01/);
});
test('numbers are unique in the whole folder, so the short key finds the work',t=>{
  const {root,write}=fixture(t);
  assert.equal(create(root,'EP','จองห้อง'),'EP-001');
  assert.equal(create(root,'EP','รายงาน'),'EP-002');
  assert.equal(create(root,'EP-001/ST','ดูเวลาว่าง'),'EP-001/ST-001');
  assert.equal(create(root,'EP-002/ST','ยอดจอง'),'EP-002/ST-002');
  assert.equal(create(root,'ST-002/TK','ตาราง'),'EP-002/ST-002/TK-001');
  assert.equal(create(root,'TK-099','การสร้างระบบ user'),'TK-099');
  assert.equal(create(root,'EP-001/ST-001/TK','แก้ Header'),'EP-001/ST-001/TK-100');
  assert.equal(find(root,'TK-100'),'EP-001/ST-001/TK-100');
  assert.equal(find(root,'EP-001/ST-001/TK-100'),'EP-001/ST-001/TK-100');
  assert.throws(()=>find(root,'TK-500'),/new TK-500/);
  assert.match(readFileSync(join(root,'work/EP-002/ticket.md'),'utf8'),/^# EP-002 รายงาน\n/);
  for(const place of ['ST','EP-009/ST','EP-001/EP','../EP','X','ST-001/TK-099'])assert.throws(()=>create(root,place,'x'),place);
  assert.throws(()=>create(root,'EP',' '),/ชื่องาน/);
  // Folders made before numbers were unique still open by their full path.
  write('work/EP-002/ST-001/ticket.md','เก่า');
  assert.equal(find(root,'EP-002/ST-001'),'EP-002/ST-001');
  assert.throws(()=>find(root,'ST-001'),/EP-001\/ST-001, EP-002\/ST-001/);
});
test('a plan starts from a free number and cannot reuse one from another Epic',t=>{
  const {root,write,fill,planned}=fixture(t);
  write('work/EP-001/ticket.md','AC-01');planned('EP-001');
  write('work/EP-002/ticket.md','AC-01');
  for(const stage of ['spec','design','diagram'])fill('EP-002',stage);
  approve(root,'EP-002','design',inspect(root,'EP-002').approve!.revision,'อนุมัติ');
  fill('EP-002','plan');
  const path=join(root,'work/EP-002/plan.md'),text=readFileSync(path,'utf8');
  assert.match(text,/^## ST-002 /m);
  writeFileSync(path,text.replace('ST-002','ST-001'));
  assert.match(inspect(root,'EP-002').problems[0],/ST-001 ถูกใช้แล้วที่ EP-001\/ST-001 ให้เริ่มจาก ST-002/);
});

test('a spec lists everything it lacks at once',t=>{
  const {root,write,fill}=fixture(t);
  write('work/EP-001/ticket.md','AC-01');
  fill('EP-001','spec',s=>s.replace(/## ปัญหา\n.*\n/,'').replace(/## ถาม-ตอบ\n.*\n/,'').replace(/^- HTTP [45]0x.*\n/gm,''));
  const all=inspect(root,'EP-001').problems.join('\n');
  for(const name of ['ปัญหา','ถาม-ตอบ','HTTP 40x','HTTP 50x'])assert(all.includes(name),name);
});
test('a changed parent plan marks the children that no longer match it',t=>{
  const {root,write,planned,pass}=fixture(t);
  const epic='work/EP-001/',path=(x:string)=>join(root,epic,x);
  write(epic+'ticket.md','AC-01');
  planned('EP-001');
  assert.deepEqual(warnings(root,'EP-001/ST-001'),[]);
  const plan=readFileSync(path('plan.md'),'utf8');
  write(epic+'plan.md',plan.replace(/^- งาน: .*$/m,'- งาน: แสดงแต้มในอีเมล'));
  pass('EP-001','plan');
  assert.match(warnings(root,'EP-001/ST-001').join(),/ไม่ตรงกับแผนของ EP-001: งาน/);
  refresh(root);
  assert.match(readFileSync(path('ST-001/status.md'),'utf8'),/ไม่ตรงกับแผนของ EP-001/);
  const ticket=readFileSync(path('ST-001/ticket.md'),'utf8');
  write(epic+'ST-001/ticket.md',ticket.replace(/## Description\n.*\n/,'## Description\nแสดงแต้มในอีเมล\n')+'\nโน้ตที่เพิ่มเองไม่นับ\n');
  assert.deepEqual(warnings(root,'EP-001/ST-001'),[]);
  write(epic+'plan.md',plan.replace('ST-001','ST-002'));
  pass('EP-001','plan');
  assert.match(warnings(root,'EP-001/ST-001').join(),/ไม่อยู่ในแผนของ EP-001/);
  // A bug is never part of the plan.
  assert.deepEqual(warnings(root,bug(root,'EP-001','แต้มผิด')),[]);
});
