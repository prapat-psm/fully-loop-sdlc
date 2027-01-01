// Run one delivery step, show its output live and keep a copy without known secrets.
import {spawn} from 'node:child_process';
import {createWriteStream} from 'node:fs';
import {createInterface} from 'node:readline';
import {finished} from 'node:stream/promises';

const limit=5_000_000;
const patterns=[
  /\b(?:gh[pousr]_|github_pat_|sk-|xox[abprs]-|glpat-|npm_)[\w-]{16,}/g,
  /\bAKIA[A-Z0-9]{16}\b/g,
  /\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]*/g,
  /(?<=\bBearer )[\w.~+/=-]{8,}/gi,
  /(?<=:\/\/[^\s/:@]*:)[^\s/@]+(?=@)/g
];
// Best effort: values of secret-looking variables plus common token formats.
export function redactor(env:NodeJS.ProcessEnv=process.env){
  const values=Object.entries(env).filter(([name,value])=>/TOKEN|SECRET|PASSW|CREDENTIAL|API_?KEY|PRIVATE_?KEY/i.test(name)&&value!==undefined&&value.length>=8).map(([,value])=>value!).sort((a,b)=>b.length-a.length);
  return (text:string)=>{
    for(const value of values)text=text.replaceAll(value,'[REDACTED]');
    for(const pattern of patterns)text=text.replace(pattern,'[REDACTED]');
    return text;
  };
}
export async function execute(cwd:string,[bin,...args]:string[],file:string,show:(line:string)=>void=console.log){
  const clean=redactor(),log=createWriteStream(file,{mode:0o600});
  let size=0,full=false;
  const write=(line:string)=>{
    const text=clean(line);
    show(text);
    if(full)return;
    size+=Buffer.byteLength(text)+1;
    full=size>limit;
    log.write(full?'[log truncated]\n':text+'\n');
  };
  // Agents must not wait for input.
  const child=spawn(bin,args,{cwd,stdio:['ignore','pipe','pipe']});
  // Not spawn's own timeout: in some Node versions it keeps running after ENOENT and holds the process open.
  const timer=setTimeout(()=>child.kill(),1200000);
  for(const stream of [child.stdout,child.stderr])createInterface({input:stream,crlfDelay:Infinity}).on('line',write);
  const exit=await new Promise<number>(done=>{
    child.on('error',e=>{write('Cannot start '+bin+': '+(e as NodeJS.ErrnoException).code);done(-1)});
    child.on('close',(code,signal)=>{if(signal)write('Stopped by '+signal);done(code??-1)});
  });
  clearTimeout(timer);
  // Let readline deliver a last line that had no newline.
  await new Promise(setImmediate);
  log.end();
  await finished(log);
  return exit;
}
