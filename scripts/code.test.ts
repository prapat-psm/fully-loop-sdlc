import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {chmodSync,existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {commit,folder} from './code.ts';
import {link} from './delivery.ts';
import {approve,build,done,fix,inspect,next,start,startReview,sync,warnings} from './work.ts';

const sh=(cwd:string,...args:string[])=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
function fixture(t:{after:(fn:()=>void)=>void}){
  const root=realpathSync(mkdtempSync(join(tmpdir(),'sdlc-'))),app=realpathSync(mkdtempSync(join(tmpdir(),'app-')));
  t.after(()=>{for(const p of [root,app])rmSync(p,{recursive:true,force:true})});
  for(const repo of [root,app]){
    sh(repo,'init','-qb','main');
    sh(repo,'config','user.name','Prapat');sh(repo,'config','user.email','prapat@example.invalid');
    sh(repo,'config','core.hooksPath',join(repo,'.git','hooks'));
    writeFileSync(join(repo,'.gitignore'),'delivery/\n*.local.json\n');
    sh(repo,'add','-A');sh(repo,'commit','-qm','start');
  }
  sh(app,'remote','add','origin','https://github.com/sample/app.git');
  link(root,app,'sample/app','node');
  writeFileSync(join(root,'agent.local.json'),'{"name":"codex"}');
  const write=(path:string,text:string)=>{mkdirSync(dirname(join(root,path)),{recursive:true});writeFileSync(join(root,path),text)};
  const fill=(key:string,stage:string)=>{
    next(root,key);
    const path='work/'+key+'/'+stage+'.md';
    write(path,readFileSync(join(root,path),'utf8').replace(/(## คำถามค้าง\n)TODO/,'$1ไม่มี').replace(/^(- (?:Happy case|API ล่มหรือ timeout|HTTP 40x|HTTP 50x|Edge case): )TODO$/gm,'$1ตอบถูก → AC-01').replace(/^- (AC-\S+) TODO$/gm,'- $1 PASS · test ผ่าน').replace('flowchart LR\n  TODO','flowchart LR\n  a --> b')
      .replace('- AC: TODO','- AC: AC-01').replace('## SUB-01 TODO','## SUB-01 เพิ่มสมาชิก').replaceAll('TODO','เนื้อหา a.ts:1'));
  };
  const plan=(key:string,subs=1)=>{
    for(const stage of ['spec','design','diagram','plan'])fill(key,stage);
    const path='work/'+key+'/plan.md',text=readFileSync(join(root,path),'utf8');
    for(let i=2;i<=subs;i++)write(path,text+'\n'+text.slice(text.indexOf('## SUB-01')).replace('SUB-01','SUB-0'+i));
    return inspect(root,key).approve!.revision;
  };
  return {root,app,write,fill,plan};
}
const pass=()=>0;

test('builds a planned task from the SDLC side and commits both repositories as the git user',async t=>{
  const {root,app,write,fill,plan}=fixture(t);
  write('work/TK-001/ticket.md','# TK-001 สมาชิกใน Header\n\nAC-01');
  const revision=plan('TK-001',2);
  await assert.rejects(()=>build(root,'TK-001',pass),/ต้องอนุมัติแผนก่อน/);
  assert(!existsSync(folder(root,'TK-001')));
  approve(root,'TK-001','plan',revision,'อนุมัติ');
  // Names exported by an AI tool must not reach the commits.
  t.after(()=>{delete process.env.GIT_AUTHOR_NAME;delete process.env.GIT_AUTHOR_EMAIL});
  process.env.GIT_AUTHOR_NAME='Claude';process.env.GIT_AUTHOR_EMAIL='noreply@anthropic.com';
  let calls=0;
  const prompts:string[]=[];
  await build(root,'TK-001',(cwd,args)=>{
    if(args[0]==='codex'){prompts.push(args.at(-1)!);writeFileSync(join(cwd,'header'+(++calls)+'.ts'),'ok')}
    return 0;
  });
  assert.match(prompts[0],/Implement only SUB-01/);assert.match(prompts[1],/Implement only SUB-02/);
  const branch='sdlc/TK-001';
  assert.equal(sh(app,'log','--format=%an <%ae>|%cn|%s','main..'+branch),[
    'Prapat <prapat@example.invalid>|Prapat|feat: เพิ่มสมาชิก (TK-001 SUB-02)','Prapat <prapat@example.invalid>|Prapat|feat: เพิ่มสมาชิก (TK-001 SUB-01)'].join('\n'));
  assert.match(sh(root,'log','--format=%an %s'),/^Prapat docs: TK-001 SUB-02 เสร็จ\nPrapat docs: TK-001 SUB-01 เสร็จ\n/);
  assert.equal(sh(app,'status','--porcelain'),'');
  assert.equal(sh(app,'branch','--show-current'),'main');

  await assert.rejects(()=>startReview(root,'TK-001',cwd=>{writeFileSync(join(cwd,'cache.json'),'{}');return 0}),/ตัวตรวจแก้ไฟล์ในโค้ด: cache\.json/);
  rmSync(join(folder(root,'TK-001'),'cache.json'));
  await startReview(root,'TK-001',pass);
  fill('TK-001','review');
  const first=inspect(root,'TK-001').approve!.revision;
  assert.match(readFileSync(join(root,'work/TK-001/review.md'),'utf8'),/feat: เพิ่มสมาชิก \(TK-001 SUB-01\)/);
  writeFileSync(join(folder(root,'TK-001'),'late.ts'),'late');
  assert.throws(()=>approve(root,'TK-001','review',first,'ผ่าน'),/โค้ดเปลี่ยน/);
  fix(root,'TK-001','แก้ชื่อ');
  assert.match(inspect(root,'TK-001').problems[0],/review TK-001 ใหม่/);
  await assert.rejects(()=>startReview(root,'TK-001',()=>1),/ไม่ผ่าน/);
  await startReview(root,'TK-001',pass);
  assert.match(readFileSync(join(root,'work/TK-001/review.md'),'utf8'),/AC-01 PASS[\s\S]*แก้ชื่อ[\s\S]*## เอกสารที่อัปเดต\nเนื้อหา/);
  approve(root,'TK-001','review',inspect(root,'TK-001').approve!.revision,'ผ่าน');
  assert.equal(inspect(root,'TK-001').state,'DONE');
  assert.deepEqual(warnings(root,'TK-001'),[]);
  await assert.rejects(()=>startReview(root,'TK-001',pass),/ยังไม่ถึงขั้นตรวจผล/);

  // A commit after acceptance was never reviewed. The same review accepts it.
  writeFileSync(join(folder(root,'TK-001'),'after.ts'),'after');
  commit(folder(root,'TK-001'),'feat: after');
  assert.match(warnings(root,'TK-001').join(),/โค้ดเปลี่ยนหลังตรวจรับ/);
  await startReview(root,'TK-001',pass);
  assert.equal(inspect(root,'TK-001').state,'REVIEW');
  approve(root,'TK-001','review',inspect(root,'TK-001').approve!.revision,'ผ่าน');
  assert.deepEqual(warnings(root,'TK-001'),[]);
  // A branch deleted after merging is normal.
  sh(app,'worktree','remove','--force',folder(root,'TK-001'));sh(app,'branch','-qD','sdlc/TK-001');
  assert.deepEqual(warnings(root,'TK-001'),[]);
});
test('failing tests and agent commits stop the build before anything is recorded',async t=>{
  const {root,app,write,plan}=fixture(t);
  write('work/BUG-001/ticket.md','จองซ้อน AC-01');
  plan('BUG-001');
  approve(root,'BUG-001','plan',inspect(root,'BUG-001').approve!.revision,'อนุมัติ');
  const agent=(extra:(cwd:string)=>void,tests:number)=>(cwd:string,args:string[])=>{
    if(args[0]!=='codex')return tests;
    writeFileSync(join(cwd,'a.ts'),String(Math.random()));extra(cwd);return 0;
  };
  await assert.rejects(()=>build(root,'BUG-001',agent(()=>{},1)),/ไม่ผ่าน: node --test/);
  assert.equal(sh(app,'log','--format=%s','main..sdlc/BUG-001'),'');
  const credited=(cwd:string)=>{sh(cwd,'add','-A');sh(cwd,'commit','-qm','x','-m','Co-Authored-By: Claude <noreply@anthropic.com>')};
  await assert.rejects(()=>build(root,'BUG-001',agent(credited,0)),/มีชื่อ AI/);
  const code=folder(root,'BUG-001');
  sh(code,'reset','-q','--soft','HEAD~1');
  await build(root,'BUG-001',agent(()=>{},0));
  assert.match(sh(code,'log','-1','--format=%s'),/^fix: .*\(BUG-001 SUB-01\)$/);
});
test('a task starts from the unmerged branch of the task it depends on',async t=>{
  const {root,app,write,plan}=fixture(t);
  write('work/EP-001/ST-001/ticket.md','x');
  write('work/EP-001/ST-001/plan.md',['## TK-001 a','- งาน: a','- AC: AC-01','- ขึ้นกับ: ไม่มี','## TK-002 b','- งาน: b','- AC: AC-01','- ขึ้นกับ: TK-001',''].join('\n'));
  for(const id of ['TK-001','TK-002']){
    const key='EP-001/ST-001/'+id;
    write('work/'+key+'/ticket.md','AC-01');
    approve(root,key,'plan',plan(key),'อนุมัติ');
    await start(root,key,pass);
    writeFileSync(join(folder(root,key),id+'.ts'),id);
    done(root,key,'SUB-01','ผ่าน');
  }
  assert.deepEqual(sh(app,'ls-tree','--name-only','sdlc/EP-001-ST-001-TK-002').split('\n'),['.gitignore','TK-001.ts','TK-002.ts']);
});
test('commit refuses secrets, AI identities, AI credits and hooks that add them',t=>{
  const {app}=fixture(t);
  const head=sh(app,'rev-parse','HEAD');
  writeFileSync(join(app,'.env.local'),'KEY=1');
  assert.throws(()=>commit(app,'feat: x'),/\.env\.local/);
  rmSync(join(app,'.env.local'));
  writeFileSync(join(app,'.env.example'),'KEY=');
  assert.throws(()=>commit(app,'feat: x\n\nGenerated by Codex'),/co-author/);
  const hook=join(app,'.git/hooks/commit-msg');
  mkdirSync(dirname(hook),{recursive:true});
  writeFileSync(hook,'#!/bin/sh\nprintf "\\n\\nCo-authored-by: Codex <codex@example.invalid>\\n" >> "$1"\n');chmodSync(hook,0o755);
  assert.throws(()=>commit(app,'feat: x'),/hook/);
  assert.equal(sh(app,'rev-parse','HEAD'),head);
  rmSync(hook);
  sh(app,'config','user.email','noreply@anthropic.com');
  assert.throws(()=>commit(app,'feat: x'),/เป็นของ AI/);
  sh(app,'config','user.email','prapat@example.invalid');
  assert(commit(app,'feat: generated by หัวข้อธรรมดา'));
  assert.equal(commit(app,'feat: again'),undefined);
});
test('a document commit leaves other staged files alone',t=>{
  const {root,write}=fixture(t);
  write('work/TK-001/ticket.md','x');
  writeFileSync(join(root,'mine.txt'),'mine');sh(root,'add','mine.txt');
  sync(root,'TK-001','note');
  assert.doesNotMatch(sh(root,'show','--name-only','--format=','HEAD'),/mine/);
  assert.equal(sh(root,'diff','--cached','--name-only'),'mine.txt');
});
test('a failing check stops a real run, commits nothing and leaves its output in the log',async t=>{
  const {root,app,write,plan}=fixture(t);
  write('work/TK-001/ticket.md','AC-01');
  approve(root,'TK-001','plan',plan('TK-001'),'อนุมัติ');
  const broken="require('node:fs').writeFileSync('a.test.js','throw Error(String(40+2)+\\' is wrong\\')')";
  writeFileSync(join(root,'agent.local.json'),JSON.stringify({name:'fake',command:[process.execPath,'-e',broken,'{prompt}']}));
  delete process.env.NODE_TEST_CONTEXT;
  await assert.rejects(()=>build(root,'TK-001'),/ไม่ผ่าน: node --test ดู .*node---test\.log/);
  const logs=join(root,'delivery/TK-001/logs'),log=readdirSync(logs).find(x=>x.endsWith('node---test.log'))!;
  assert.match(readFileSync(join(logs,log),'utf8'),/42 is wrong/);
  assert.equal(sh(app,'log','--format=%s','main..sdlc/TK-001'),'');
  assert.deepEqual(inspect(root,'TK-001').open,['SUB-01']);
});
