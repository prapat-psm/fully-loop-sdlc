import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {mkdtempSync,realpathSync,writeFileSync,readdirSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {link,prepare,run} from './delivery.ts';
for(const scenario of ['review','wrong repo','failed tests','stale task','empty change']){
 test('delivery '+scenario,async t=>{
  const temp=()=>realpathSync(mkdtempSync(join(tmpdir(),'loop-')));
  const root=temp(),repo=temp();
  t.after(()=>{for(const p of [root,repo])rmSync(p,{recursive:true,force:true})});
  const git=(...args:string[])=>execFileSync('git',args,{cwd:repo,encoding:'utf8'});
  git('init','-qb','main');
  git('remote','add','origin','git@github.com:sample/app.git');
  git('-c','user.name=Test','-c','user.email=test@example.invalid','commit','--allow-empty','-qm','start');
  if(scenario==='wrong repo')return assert.throws(()=>link(root,repo,'sample/other','node'),/Wrong/);
  link(root,repo,'sample/app','node');
  writeFileSync(join(root,'agent.local.json'),'{"name":"codex"}');
  const file=join(root,'APP-1.md');
  writeFileSync(file,'add test');
  const {revision}=prepare(root,file);
  if(scenario==='stale task'){
    writeFileSync(file,'changed');
    return assert.rejects(()=>run(root,file,revision),/outdated/);
  }
  const invoke=()=>run(root,file,revision,(cwd,args)=>{
    if(args[0]==='codex'){
      if(scenario!=='empty change')writeFileSync(join(cwd,'app.test.ts'),"import {test} from 'node:test'; test('check',()=>{});");
      return 0;
    }
    if(scenario==='failed tests')return 1;
    if(scenario==='empty change')return 0;
    const env={...process.env};delete env.NODE_TEST_CONTEXT;
    assert.match(execFileSync(process.execPath,['--test','app.test.ts'],{cwd,env,encoding:'utf8'}),/pass 1/);return 0;
  });
  if(scenario==='review')assert.equal((await invoke()).state,'REVIEW');
  else await assert.rejects(invoke);
  const dir=join(root,'delivery','APP-1');
  const report=JSON.parse(readFileSync(join(dir,readdirSync(dir)[0],'result.json'),'utf8'));
  assert.equal(report.state,scenario==='review'?'REVIEW':scenario==='failed tests'?'FAILED':'NO_CHANGE');
  assert.equal(git('status','--porcelain'),'');
 });
}

test('reports modified and Thai file names exactly, on a branch with a slash',async t=>{
  const temp=()=>realpathSync(mkdtempSync(join(tmpdir(),'loop-')));
  const root=temp(),repo=temp();
  t.after(()=>{for(const p of [root,repo])rmSync(p,{recursive:true,force:true})});
  const git=(...args:string[])=>execFileSync('git',args,{cwd:repo,encoding:'utf8'});
  git('init','-qb','release/1.0');
  git('remote','add','origin','https://github.com/sample/app.git');
  writeFileSync(join(repo,'app.ts'),'old');
  git('add','-A');
  git('-c','user.name=Test','-c','user.email=test@example.invalid','commit','-qm','start');
  link(root,repo,'sample/app','node','release/1.0');
  writeFileSync(join(root,'agent.local.json'),'{"name":"codex"}');
  const file=join(root,'APP-1.md');
  writeFileSync(file,'change');
  const report=await run(root,file,prepare(root,file).revision,(cwd,args)=>{
    if(args[0]==='codex'){writeFileSync(join(cwd,'app.ts'),'new');writeFileSync(join(cwd,'ทดสอบ.ts'),'')}
    return 0;
  });
  assert.deepEqual(report.files,[' M app.ts','?? ทดสอบ.ts']);
});

test('changing the agent after preview needs a new approval',async t=>{
  const temp=()=>realpathSync(mkdtempSync(join(tmpdir(),'loop-')));
  const root=temp(),repo=temp();
  t.after(()=>{for(const p of [root,repo])rmSync(p,{recursive:true,force:true})});
  const git=(...args:string[])=>execFileSync('git',args,{cwd:repo,encoding:'utf8'});
  git('init','-qb','main');
  git('remote','add','origin','https://github.com/sample/app.git');
  git('-c','user.name=Test','-c','user.email=test@example.invalid','commit','--allow-empty','-qm','start');
  link(root,repo,'sample/app','node');
  const file=join(root,'APP-1.md');
  writeFileSync(file,'change');
  writeFileSync(join(root,'agent.local.json'),'{"name":"codex"}');
  const {revision}=prepare(root,file);
  writeFileSync(join(root,'agent.local.json'),'{"name":"claude"}');
  await assert.rejects(()=>run(root,file,revision),/outdated/);
});

test('a failing check leaves its output next to the review',async t=>{
  const temp=()=>realpathSync(mkdtempSync(join(tmpdir(),'loop-')));
  const root=temp(),repo=temp();
  t.after(()=>{for(const p of [root,repo])rmSync(p,{recursive:true,force:true})});
  const git=(...args:string[])=>execFileSync('git',args,{cwd:repo,encoding:'utf8'});
  git('init','-qb','main');
  git('remote','add','origin','https://github.com/sample/app.git');
  git('-c','user.name=Test','-c','user.email=test@example.invalid','commit','--allow-empty','-qm','start');
  link(root,repo,'sample/app','node');
  const write="require('node:fs').writeFileSync('a.test.js','throw Error(String(40+2)+\\' is wrong\\')')";
  writeFileSync(join(root,'agent.local.json'),JSON.stringify({name:'fake',command:[process.execPath,'-e',write,'{prompt}']}));
  const file=join(root,'APP-1.md');
  writeFileSync(file,'break it');
  delete process.env.NODE_TEST_CONTEXT;
  await assert.rejects(()=>run(root,file,prepare(root,file).revision),/Failed: node --test\. See .*02-node---test\.log/);
  const dir=join(root,'delivery/APP-1',readdirSync(join(root,'delivery/APP-1'))[0]);
  const report=JSON.parse(readFileSync(join(dir,'result.json'),'utf8'));
  assert.equal(report.state,'FAILED');
  assert.match(readFileSync(join(dir,report.steps[1].log),'utf8'),/42 is wrong/);
  assert(readFileSync(join(dir,'review.md'),'utf8').includes(report.steps[1].log));
});
