import {test,type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {detectProfile,setup} from './setup.ts';
import {linked} from './delivery.ts';

const next={dependencies:{next:'16.0.0'},devDependencies:{vitest:'4.0.0'},scripts:{build:'next build'}};
function workspace(t:TestContext,pkg:object=next,lock='pnpm-lock.yaml'){
  const base=realpathSync(mkdtempSync(join(tmpdir(),'fl-setup-')));
  t.after(()=>rmSync(base,{recursive:true,force:true}));
  const root=join(base,'Web SDLC'),app=join(base,'web-app');
  mkdirSync(root);mkdirSync(app);
  const git=(...args:string[])=>execFileSync('git',args,{cwd:app,encoding:'utf8'});
  writeFileSync(join(root,'package.json'),JSON.stringify({name:'fully-loop-starter',version:'0.1.0'}));
  writeFileSync(join(root,'package-lock.json'),JSON.stringify({name:'fully-loop-starter',packages:{'':{name:'fully-loop-starter'}}}));
  writeFileSync(join(root,'brief.example.md'),'FR-001 example');
  writeFileSync(join(app,'package.json'),JSON.stringify(pkg));
  writeFileSync(join(app,lock),'');
  git('init','-qb','develop');
  git('remote','add','origin','git@github.com:sample/web-app.git');
  git('add','.');
  git('-c','user.name=Test','-c','user.email=test@example.invalid','commit','-qm','start');
  const json=(name:string)=>JSON.parse(readFileSync(join(root,name),'utf8'));
  return {root,app,git,json};
}

test('links a Next.js app using its own origin, branch and package manager',t=>{
  const {root,app,json}=workspace(t);
  setup(root,app);
  assert.deepEqual(json('codebase.local.json'),{repo:app,origin:'sample/web-app',profile:'next',branch:'develop'});
});
test('names the copy after its folder and starts a brief',t=>{
  const {root,app,json}=workspace(t);
  setup(root,app);
  assert.equal(json('package.json').name,'web-sdlc');
  assert.equal(json('package.json').version,'0.1.0');
  assert.equal(json('package-lock.json').name,'web-sdlc');
  assert.equal(json('package-lock.json').packages[''].name,'web-sdlc');
  assert.equal(readFileSync(join(root,'brief.md'),'utf8'),'FR-001 example');
});
test('running again keeps the brief and the existing link',t=>{
  const {root,app}=workspace(t);
  setup(root,app);
  writeFileSync(join(root,'brief.md'),'my brief');
  const before=readFileSync(join(root,'codebase.local.json'),'utf8');
  setup(root,app);
  assert.equal(readFileSync(join(root,'brief.md'),'utf8'),'my brief');
  assert.equal(readFileSync(join(root,'codebase.local.json'),'utf8'),before);
});
test('refuses to point an existing link at another app',t=>{
  const {root,app}=workspace(t),other=workspace(t);
  setup(root,app);
  assert.throws(()=>setup(root,other.app),/already linked/);
});
test('changes nothing when the app cannot be linked',t=>{
  const {root,app,git,json}=workspace(t);
  git('remote','set-url','origin','https://gitlab.com/sample/web-app.git');
  assert.throws(()=>setup(root,app),/GitHub/);
  assert.equal(json('package.json').name,'fully-loop-starter');
  assert(!existsSync(join(root,'brief.md')));
});
test('asks for a branch when the app is on a detached HEAD',t=>{
  const {root,app,git}=workspace(t);
  git('checkout','-q','--detach');
  assert.throws(()=>setup(root,app),/branch/);
});
test('prefers the default branch over a checked-out feature branch',t=>{
  const {root,app,git,json}=workspace(t);
  git('update-ref','refs/remotes/origin/develop','HEAD');
  git('symbolic-ref','refs/remotes/origin/HEAD','refs/remotes/origin/develop');
  git('checkout','-qb','feature-cart');
  setup(root,app);
  assert.equal(json('codebase.local.json').branch,'develop');
});
test('a chosen profile wins over detection',t=>{
  const {root,app,json}=workspace(t);
  setup(root,app,'node');
  assert.equal(json('codebase.local.json').profile,'node');
});
test('the Next.js checks run vitest once, never in watch mode',t=>{
  for(const [lock,install,vitest] of [
    ['pnpm-lock.yaml',['pnpm','install','--frozen-lockfile'],['pnpm','exec','vitest','run']],
    ['package-lock.json',['npm','ci'],['npm','exec','--no','--','vitest','run']]
  ] as const){
    const {root,app}=workspace(t,next,lock);
    setup(root,app);
    const {checks}=linked(root);
    assert.deepEqual(checks.slice(0,2),[install,vitest]);
    assert.deepEqual(checks[2].slice(-2),['run','build']);
  }
});
test('detects Nest and explains what it cannot detect',t=>{
  const nest=workspace(t,{dependencies:{'@nestjs/core':'11.0.0'}});
  assert.equal(detectProfile(nest.app),'nest');
  // Nest 12 starts new apps with vitest, which stops at Jest's --runInBand.
  const nest12=workspace(t,{dependencies:{'@nestjs/core':'12.0.1'},devDependencies:{vitest:'5.1.2'}});
  setup(nest12.root,nest12.app);
  assert.equal(nest12.json('codebase.local.json').profile,'nest-vitest');
  assert(!linked(nest12.root).checks.flat().includes('--runInBand'));
  const noVitest=workspace(t,{dependencies:{next:'16.0.0'}});
  assert.throws(()=>detectProfile(noVitest.app),/vitest/);
  const yarn=workspace(t,next,'yarn.lock');
  assert.throws(()=>detectProfile(yarn.app),/lockfile/);
  const other=workspace(t,{});
  assert.throws(()=>detectProfile(other.app),/profile/);
});
