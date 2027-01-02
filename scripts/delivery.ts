// The one app this SDLC folder works on. Code is written only by work.ts, after the plan is approved.
import {spawnSync} from 'node:child_process';
import {existsSync,readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {join,sep} from 'node:path';
import assert from 'node:assert/strict';

export const profiles:Record<string,string[][]>={
  // vitest run exits after one pass. A plain "vitest" script would wait in watch mode.
  next:[['pnpm','install','--frozen-lockfile'],['pnpm','exec','vitest','run'],['pnpm','run','build']],
  'next-npm':[['npm','ci'],['npm','exec','--no','--','vitest','run'],['npm','run','build']],
  nest:[['pnpm','install','--frozen-lockfile'],['pnpm','run','build'],['pnpm','run','test','--runInBand'],['pnpm','run','test:e2e','--runInBand']],
  // Nest 12 and later. Its own scripts call "vitest run", which does not accept Jest's --runInBand.
  'nest-vitest':[['pnpm','install','--frozen-lockfile'],['pnpm','run','build'],['pnpm','run','test'],['pnpm','run','test:e2e']],
  loop:[['npm','ci'],['npm','run','typecheck'],['npm','test']],
  node:[['node','--test']]
};
function git(cwd:string,...args:string[]){
  const r=spawnSync('git',['-c','core.quotePath=false',...args],{cwd,encoding:'utf8',timeout:60000});
  assert(r.status===0,'Git failed: '+args[0]+' (check repo, branch and Git configuration)');
  return r.stdout.trimEnd(); // Leading spaces are part of git status codes.
}
type Link={repo:string;origin:string;branch:string;profile:string};
function verify(root:string,c:Link){
  const repo=realpathSync(c.repo);
  assert(repo===c.repo&&git(repo,'rev-parse','--show-toplevel')===repo,'Not repository root');
  assert(root!==repo&&!repo.startsWith(root+sep)&&!root.startsWith(repo+sep),'Use separate directories');
  assert(Object.hasOwn(profiles,c.profile)&&/^[\w./-]+$/.test(c.branch)&&!c.branch.startsWith('-'),'Invalid profile or branch');
  const origin=git(repo,'remote','get-url','origin').replace(/^git@github.com:/,'https://github.com/').replace(/\.git$/,'');
  assert(/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(origin)&&origin==='https://github.com/'+c.origin,'Wrong GitHub repository');
  return git(repo,'rev-parse','--verify','refs/heads/'+c.branch+'^{commit}');
}
export function link(root:string,path:string,origin:string,profile:string,branch='main'){
  const config={repo:realpathSync(path),origin,profile,branch};
  verify(root,config);
  writeFileSync(join(root,'codebase.local.json'),JSON.stringify(config,null,2),{flag:'wx',mode:0o600});
}
export function linked(root:string){
  const settings=join(root,'codebase.local.json');
  assert(existsSync(settings),'ยังไม่ได้ผูกกับแอป ให้รัน npm run setup -- APP_PATH');
  const config:Link=JSON.parse(readFileSync(settings,'utf8'));
  return {config,base:verify(root,config),checks:profiles[config.profile]};
}
