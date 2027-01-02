// Turn a fresh copy of the template into one project's SDLC folder. Safe to run again.
import {spawnSync} from 'node:child_process';
import {copyFileSync,existsSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {basename,join} from 'node:path';
import assert from 'node:assert/strict';
import {link,profiles} from './delivery.ts';

const json=(path:string)=>JSON.parse(readFileSync(path,'utf8'));
function git(cwd:string,...args:string[]){
  const r=spawnSync('git',args,{cwd,encoding:'utf8'});
  return r.status===0?r.stdout.trim():'';
}

export function detectProfile(app:string){
  const choose='Choose a profile yourself: npm run setup -- APP_PATH PROFILE ('+Object.keys(profiles).join(', ')+')';
  const file=join(app,'package.json');
  assert(existsSync(file),'No package.json in the app. '+choose);
  const pkg=json(file);
  const deps={...pkg.dependencies,...pkg.devDependencies};
  const pnpm=existsSync(join(app,'pnpm-lock.yaml')),npm=existsSync(join(app,'package-lock.json'));
  if(deps.next){
    assert(deps.vitest,'Next.js app has no vitest. Install it first, or: '+choose);
    assert(pnpm||npm,'No pnpm or npm lockfile in the app. '+choose);
    return pnpm?'next':'next-npm';
  }
  if(deps['@nestjs/core']&&pnpm)return deps.vitest?'nest-vitest':'nest';
  throw Error('Cannot detect a profile. '+choose);
}

function detectBranch(app:string){
  const main=git(app,'symbolic-ref','--short','refs/remotes/origin/HEAD').replace(/^origin\//,'');
  const branch=main&&git(app,'rev-parse','--verify','refs/heads/'+main)?main:git(app,'branch','--show-current');
  assert(branch,'Cannot tell which branch to use. Check out the main branch in the app first.');
  return branch;
}

function rename(root:string){
  const name=basename(root).toLowerCase().replace(/[^a-z0-9._-]+/g,'-').replace(/^[-._]+|[-._]+$/g,'');
  if(!name)return;
  for(const file of ['package.json','package-lock.json']){
    const path=join(root,file);
    if(!existsSync(path))continue;
    const data=json(path);
    data.name=name;
    if(data.packages?.[''])data.packages[''].name=name;
    writeFileSync(path,JSON.stringify(data,null,2)+'\n');
  }
}

export function setup(root:string,path:string,profile?:string,branch?:string){
  const app=realpathSync(path);
  const config=join(root,'codebase.local.json');
  if(existsSync(config)){
    const linked=json(config).repo;
    assert(linked===app,'This folder is already linked to '+linked+'. Use one copy per app.');
  }else{
    const origin=git(app,'remote','get-url','origin').match(/github\.com[:/]([\w.-]+\/[\w.-]+?)(\.git)?$/)?.[1];
    assert(origin,'The app needs a GitHub remote named origin');
    // Link first: it verifies the app, so a failure leaves this folder unchanged.
    link(root,app,origin,profile??detectProfile(app),branch??detectBranch(app));
  }
  rename(root);
  const brief=join(root,'brief.md');
  if(!existsSync(brief))copyFileSync(join(root,'brief.example.md'),brief);
  return json(config) as {repo:string;origin:string;branch:string;profile:string};
}

if(import.meta.main){
  try{
    const [path,profile,branch]=process.argv.slice(2);
    assert(path,'Usage: npm run setup -- APP_PATH [PROFILE] [BRANCH]');
    const c=setup(realpathSync('.'),path,profile,branch);
    console.log('เชื่อมกับ '+c.origin+' · branch '+c.branch+' · profile '+c.profile);
    for(const check of profiles[c.profile])console.log('  ตรวจด้วย: '+check.join(' '));
    console.log('ต่อไป: ให้เจ้าของงานบอกความต้องการในแชต เช่น /epic-writer สร้างระบบสมาชิก');
  }catch(e){console.error(e instanceof Error?e.message:'Failed');process.exitCode=1}
}
