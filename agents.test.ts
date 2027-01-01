import {test,type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {chmodSync,existsSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {delimiter,join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {choose,fill,names,save} from './agents.ts';

function folder(t:TestContext){
  const root=mkdtempSync(join(tmpdir(),'fl-agents-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  return root;
}
test('every built-in agent receives the prompt as one untouched argument',t=>{
  const root=folder(t);
  const prompt='บรรทัดแรก\n$& "quoted" --flag';
  for(const name of names){
    save(root,{name});
    const args=fill(choose(root),prompt);
    assert.equal(args[0],name);
    assert.equal(args.filter(x=>x===prompt).length,1);
  }
});
test('uses the only installed agent and never guesses between several',t=>{
  const root=folder(t);
  assert.equal(choose(root,bin=>bin==='gemini').name,'gemini');
  assert.throws(()=>choose(root,()=>true),/พบ AI หลายตัว: codex, claude, gemini, copilot, grok, qwen/);
  assert.throws(()=>choose(root,()=>false),/ไม่พบ AI/);
});
test('accepts any other CLI and rejects one without a prompt slot',t=>{
  const root=folder(t);
  save(root,{name:'opencode',command:['opencode','run','--auto','{prompt}']});
  assert.deepEqual(fill(choose(root),'งาน'),['opencode','run','--auto','งาน']);
  assert.throws(()=>save(root,{name:'opencode',command:['opencode','run']}),/\{prompt\}/);
  assert.throws(()=>save(root,{name:'unknown'}),/npm run agent/);
});
test('agent command saves the choice and plan starts that agent',{skip:process.platform==='win32'},t=>{
  const root=folder(t);
  const bin=join(root,'my-ai');
  writeFileSync(bin,'#!/bin/sh\nprintf "%s" "$2" > "$SEEN"\nexit 3\n');
  chmodSync(bin,0o755);
  const seen=join(root,'seen');
  const run=(file:string,...args:string[])=>spawnSync(process.execPath,[resolve(file),...args],{cwd:root,encoding:'utf8',env:{...process.env,SEEN:seen,PATH:root+delimiter+process.env.PATH}});
  assert.match(run('agents.ts','custom','my-ai','-p','{prompt}').stdout,/ใช้ my-ai/);
  for(const path of ['.agents','workflow.ts','policy.ts','validate.ts'])assert.equal(spawnSync('cp',['-R',resolve(path),root]).status,0);
  writeFileSync(join(root,'brief.md'),'FR-001');
  const r=run('main.ts','plan');
  assert.match(r.stderr,/my-ai failed/);
  assert.match(readFileSync(seen,'utf8'),/agile-orchestrator/);
  assert(!existsSync(join(root,'planning')));
});
test('agent test tells which ability is missing',{skip:process.platform==='win32'},t=>{
  const root=folder(t);
  const run=(body:string)=>{
    writeFileSync(join(root,'my-ai'),'#!/bin/sh\n'+body);
    chmodSync(join(root,'my-ai'),0o755);
    save(root,{name:'my-ai',command:[join(root,'my-ai'),'{prompt}']});
    return spawnSync(process.execPath,[resolve('agents.ts'),'test'],{cwd:root,encoding:'utf8'});
  };
  const good=run('echo ok > planning/file.txt\nnode probe.mjs\n');
  assert.equal(good.status,0,good.stderr);
  const bad=run('node probe.mjs\n'); // What Claude did when its edit permission was held back.
  assert.equal(bad.status,1);
  assert.match(bad.stdout,/เขียนไฟล์ FAIL · รันคำสั่ง PASS/);
});
test('a missing command is reported when choosing and before planning',t=>{
  const root=folder(t);
  const run=(file:string,...args:string[])=>spawnSync(process.execPath,[resolve(file),...args],{cwd:root,encoding:'utf8'});
  const r=run('agents.ts','custom','no-such-ai','{prompt}');
  assert.equal(r.status,1);
  assert.match(r.stderr,/ไม่พบคำสั่ง no-such-ai/);
  assert.equal(spawnSync('cp',['-R',resolve('.agents'),root]).status,0);
  writeFileSync(join(root,'brief.md'),'FR-001');
  assert.match(run('main.ts','plan').stderr,/ไม่พบคำสั่ง no-such-ai/);
});
test('agent entry files point to the single AGENTS.md',()=>{
  for(const file of ['CLAUDE.md','GEMINI.md'])assert.equal(readFileSync(file,'utf8').trim(),'@AGENTS.md');
  const guide=readFileSync('AGENTS.md','utf8');
  const skills=readdirSync('.agents/skills');
  for(const skill of skills)assert(guide.includes('.agents/skills/'+skill+'/SKILL.md'),skill);
  // Claude Code only reads .claude/skills. Links keep one real copy.
  assert.deepEqual(readdirSync('.claude/skills'),skills);
  for(const skill of skills){
    const text=readFileSync(join('.claude/skills',skill,'SKILL.md'),'utf8');
    assert.equal(text,readFileSync(join('.agents/skills',skill,'SKILL.md'),'utf8'));
    assert(text.startsWith('---\nname: '+skill+'\ndescription: '),skill);
  }
});
