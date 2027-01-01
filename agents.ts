// The only file that knows how to start an AI CLI. Skills, tickets and checks stay agent-neutral.
import {spawnSync} from 'node:child_process';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const slot='{prompt}';
// Each built-in agent edits only its working directory, runs commands in its own sandbox and never waits for an answer.
const builtin:Record<string,{command:string[];check:string[]}>={
  codex:{command:['codex','exec','--sandbox','workspace-write',slot],check:['login','status']},
  claude:{command:['claude','-p',slot,'--permission-mode','acceptEdits','--permission-prompts','none','--strict-mcp-config','--settings',
    JSON.stringify({sandbox:{enabled:true,autoAllowBashIfSandboxed:true,allowUnsandboxedCommands:false,failIfUnavailable:true}})],check:['auth','status']},
  gemini:{command:['gemini','--sandbox','--skip-trust','--approval-mode','yolo','-p',slot],check:['--version']},
  copilot:{command:['copilot','-p',slot,'--sandbox','--allow-all-tools','--no-ask-user','--disable-builtin-mcps','--deny-tool=shell(git push)','--deny-tool=shell(git commit)'],check:['--version']}
};
export const names=Object.keys(builtin);
export interface Agent {name:string;command:string[]}
type Ready=(bin:string,args:string[])=>boolean;
const ready:Ready=(bin,args)=>spawnSync(bin,args,{stdio:'ignore',timeout:30000}).status===0;
// Only tells whether the command exists. Any exit code will do.
export const installed=(bin:string)=>(spawnSync(bin,['--version'],{stdio:'ignore',timeout:30000}).error as NodeJS.ErrnoException|undefined)?.code!=='ENOENT';
const settings=(root:string)=>join(root,'agent.local.json');
const usage='เลือก AI ด้วย npm run agent -- use '+names.join('|')+' หรือ npm run agent -- custom COMMAND ... '+slot;

function valid(a:Agent){
  assert(a&&/^[\w.-]+$/.test(a.name)&&Array.isArray(a.command)&&a.command.every(x=>typeof x==='string'),'agent.local.json ไม่ถูกต้อง '+usage);
  assert(a.command.length>1&&a.command.slice(1).filter(x=>x.includes(slot)).length===1,'คำสั่งต้องมี '+slot+' หนึ่งตำแหน่ง '+usage);
  return a;
}
// Saved choice first. Otherwise use the only installed agent, and never guess between several.
export function choose(root:string,isReady:Ready=ready):Agent{
  if(existsSync(settings(root))){
    const saved=JSON.parse(readFileSync(settings(root),'utf8'));
    return valid(saved?.command?saved:{name:saved?.name,command:Object.hasOwn(builtin,saved?.name)?builtin[saved.name].command:[]});
  }
  const found=names.filter(x=>isReady(x,['--version']));
  assert(found.length===1,(found.length?'พบ AI หลายตัว: '+found.join(', '):'ไม่พบ AI ที่รองรับ')+' '+usage);
  return {name:found[0],command:builtin[found[0]].command};
}
export function save(root:string,agent:{name:string;command?:string[]}){
  assert(agent.command||Object.hasOwn(builtin,agent.name),usage);
  if(agent.command)valid(agent as Agent);
  writeFileSync(settings(root),JSON.stringify(agent,null,2)+'\n',{mode:0o600});
}
// A replacer function keeps "$&" and similar text in a ticket unchanged.
export const fill=(agent:Agent,prompt:string)=>agent.command.map(x=>x.replace(slot,()=>prompt));
export function health(agent:Agent,isReady:Ready=ready){
  const known=Object.hasOwn(builtin,agent.name)?builtin[agent.name].check:['--version'];
  return isReady(agent.command[0],known);
}

if(import.meta.main){
  try{
    const [action,name,...rest]=process.argv.slice(2);
    const root=process.cwd();
    if(action==='use'&&name&&!rest.length)save(root,{name});
    else if(action==='custom'&&name)save(root,{name:name.split(/[\\/]/).at(-1)!,command:[name,...rest]});
    else assert(!action,usage);
    const agent=choose(root);
    console.log('ใช้ '+agent.name+': '+agent.command.join(' '));
    assert(installed(agent.command[0]),'ไม่พบคำสั่ง '+agent.command[0]+' ในเครื่อง ติดตั้งหรือเพิ่มใน PATH ก่อน');
  }catch(e){console.error(e instanceof Error?e.message:'Failed');process.exitCode=1}
}
