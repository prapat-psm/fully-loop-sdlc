import {plan} from './planner.ts';
import {existsSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {render,read,sprint} from './workflow.ts';
import {choose,health} from './agents.ts';
function network(){
  const mac='/Applications/Tailscale.app/Contents/MacOS/Tailscale';
  const r=spawnSync(existsSync(mac)?mac:'tailscale',['status','--json'],{encoding:'utf8',timeout:8000});
  assert(r.status===0,'Open Tailscale or enable its CLI');
  const s=JSON.parse(r.stdout);
  assert(s.BackendState==='Running'&&s.Self?.Online,'Tailscale is not online');
  const peers=Object.values<{OS:string;Online:boolean}>(s.Peer??{});
  const phones=peers.filter(x=>/^(ios|android)$/i.test(x.OS));
  console.log('Tailscale online · visible mobile peers online',phones.filter(x=>x.Online).length,'of',phones.length);
}
function flow(mode:string,path:string,out:string){
  assert(['build','check'].includes(mode)&&path&&out,'Usage: main.ts flow build|check <flow.json> <flow.md>');
  const report=render(JSON.parse(read(path)));
  if(mode==='build')writeFileSync(out,report);
  else assert(read(out)===report,'Flow outdated. Run flow build.');
  console.log('Flow PASS',out);
}
function main(){
  const [mode,action,input,out]=process.argv.slice(2);
  if(mode==='network')return network();
  if(mode==='doctor'){
    const git=spawnSync('git',['rev-parse','--show-toplevel'],{stdio:'ignore'}).status===0;
    console.log('git',git?'OK':'unavailable');if(!git)process.exitCode=1;
    for(const [name,ok] of [['node',Number(process.versions.node.split('.')[0])>=24],['skills',existsSync('.agents/skills/agile-orchestrator/route.md')&&existsSync('.agents/skills/flow-generator/SKILL.md')&&existsSync('.claude/skills/epic-writer/SKILL.md')]] as const){
      console.log(name,ok?'OK':name==='node'?'needs version 24 or later':'missing in .agents/skills or .claude/skills');if(!ok)process.exitCode=1;
    }
    try{
      const agent=choose(process.cwd()),ok=health(agent);
      console.log(agent.name,ok?'OK':'not installed or not signed in');if(!ok)process.exitCode=1;
    }catch(e){
      // Skills run in the AI that is already open. Only plan and delivery start one.
      console.log('ใช้ skill ใน AI ที่เปิดอยู่ได้เลย · ถ้าจะให้โปรแกรมเปิด AI: '+(e as Error).message);
    }
    return;
  }
  if(mode==='flow')return flow(action,input,out);
  if(mode==='check'&&action==='fail'||mode==='fail')return sprint(8,true);
  assert(['check','plan'].includes(mode),'Unknown mode');
  if(mode==='check'){
  console.log(sprint(action==='--budget'?Number(input):8));
  flow('check','booking.json','booking.md');
  return;
  }
  if(mode==='plan'){
    plan(process.cwd());
    console.log('Review planning/preview.md manually');
  }
}
try{main()}catch(e){console.error(e instanceof Error?e.message:'Failed');process.exitCode=1}
