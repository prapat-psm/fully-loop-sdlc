import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,rmSync,writeFileSync,cpSync,symlinkSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
const cli=([file,...args]:string[],cwd='.')=>spawnSync(process.execPath,[resolve('scripts',file),...args],{cwd,encoding:'utf8'});
test('CLI mistakes print one clear line, not a stack trace',t=>{
  const cwd=mkdtempSync(join(tmpdir(),'fl-cli-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  for(const [args,reason] of [
    [['main.ts','flow','check'],/Usage: main\.ts flow/],
    [['delivery.ts','preview'],/Usage: delivery/],
    [['delivery.ts','preview','APP-1.md'],/Run delivery link first/],
    [['delivery.ts'],/Usage: delivery/]
  ] as [string[],RegExp][]){
    const r=cli(args,cwd);
    assert.equal(r.status,1);
    assert.match(r.stderr,reason);
    assert(!r.stderr.includes('    at '),r.stderr);
  }
});
test('doctor checks only what the SDLC needs',()=>{
  const out=cli(['main.ts','doctor']);
  assert.match(out.stdout,/node OK/);
  assert.match(out.stdout,/skills OK/);
  assert(!/Tailscale/.test(out.stdout+out.stderr));
});
test('typecheck ignores app code inside delivery worktrees',t=>{
  const root=mkdtempSync(join(tmpdir(),'fl-types-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  cpSync('tsconfig.json',join(root,'tsconfig.json'));
  symlinkSync(resolve('node_modules'),join(root,'node_modules'));
  mkdirSync(join(root,'delivery/APP-1/id/code'),{recursive:true});
  mkdirSync(join(root,'scripts'));
  writeFileSync(join(root,'scripts/ok.ts'),'export const x:number=1;');
  writeFileSync(join(root,'delivery/APP-1/id/code/app.ts'),'let x:number="bad";');
  const r=spawnSync(process.execPath,[resolve('node_modules/typescript/bin/tsc'),'--noEmit'],{cwd:root,encoding:'utf8'});
  assert.equal(r.status,0,r.stdout);
});
