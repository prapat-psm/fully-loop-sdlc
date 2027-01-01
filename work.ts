// Gate each Epic, Story, Task or Bug: analysis -> design -> plan -> review. Never calls AI, Jira or Git.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {checkCapacity} from './policy.ts';

type Type='EP'|'ST'|'TK'|'BUG';
type Stage='analysis'|'design'|'plan'|'review';
type Gate=Exclude<Stage,'analysis'>;
export type State='ANALYSIS'|'DESIGN'|'PLAN'|'BUILD'|'CHILDREN'|'REVIEW'|'DONE';
export interface Report {key:string;state:State;file?:string;problems:string[];approve?:{gate:Gate;revision:string};children?:string[];bundle?:string}
interface Item {id:string;title:string;fields:Record<string,string>}

const keyPattern=/^(EP-\d{3,}(\/ST-\d{3,}(\/(TK|BUG)-\d{3,})?|\/(TK|BUG)-\d{3,})?|(TK|BUG)-\d{3,})$/;
const idPattern=/\b(?:AC|N?FR)-\d+(?:\.\d+)?\b/g;
const code=['ทางเลือก','แนวทางที่เลือก','ไฟล์ที่แก้','การทดสอบ','ความเสี่ยงและการย้อนกลับ'];
// Required headings and the hint placed under each one in a new file.
const sections:Record<'analysis'|'design',Record<Type,string[]>>={
  analysis:{
    EP:['Description','ปัญหาและเป้าหมาย','ผู้ใช้','ขอบเขต','AC','คำถามค้าง'],
    ST:['Description','ที่มา','AC','กรณีผิดพลาด','คำถามค้าง'],
    TK:['Description','Root cause','โค้ดปัจจุบัน','AC','คำถามค้าง'],
    BUG:['Description','วิธีทำซ้ำ','Root cause','โค้ดปัจจุบัน','AC','คำถามค้าง']
  },
  design:{
    EP:['ทางเลือก','แนวทางที่เลือก','สถาปัตยกรรม','ความเสี่ยงและการย้อนกลับ'],
    ST:['ทางเลือก','แนวทางที่เลือก','API ข้อมูล และ UI','การทดสอบ','ความเสี่ยงและการย้อนกลับ'],
    TK:code,BUG:code
  }
};
const items:Record<Type,{pattern:RegExp;sample:string;fields:string[]}>={
  EP:{pattern:/^ST-\d{3,}$/,sample:'ST-001',fields:['งาน','AC','แต้ม','Sprint','ขึ้นกับ']},
  ST:{pattern:/^TK-\d{3,}$/,sample:'TK-001',fields:['งาน','AC','ขึ้นกับ']},
  TK:{pattern:/^SUB-\d{2,}$/,sample:'SUB-01',fields:['งาน','ไฟล์','Test','AC','ขึ้นกับ']},
  BUG:{pattern:/^SUB-\d{2,}$/,sample:'SUB-01',fields:['งาน','ไฟล์','Test','AC','ขึ้นกับ']}
};
const read=(path:string)=>readFileSync(path,'utf8').replace(/\r\n/g,'\n');
const ids=(text:string)=>new Set(text.match(idPattern));
const typeOf=(key:string)=>key.split('/').at(-1)!.split('-')[0] as Type;
const ticketPath=(root:string,key:string)=>join(root,'tickets',key+'.md');
const workPath=(root:string,key:string)=>join(root,'work',key);

function headings(text:string){
  const found=new Map<string,string>();
  for(const part of text.split(/^## /m).slice(1)){
    const end=part.indexOf('\n');
    const name=(end<0?part:part.slice(0,end)).trim();
    assert(!found.has(name),'หัวข้อซ้ำ: '+name);
    found.set(name,end<0?'':part.slice(end+1).trim());
  }
  return found;
}
// Each criterion is one "AC-01 ..." line, as in agile-orchestrator, so it can be copied to a child ticket.
function criteria(analysis:string){
  const found=new Map<string,string>();
  for(const line of (headings(analysis).get('AC')??'').split('\n')){
    const id=line.match(/^(?:- )?((?:AC|N?FR)-\d+(?:\.\d+)?) +\S/)?.[1];
    if(!id)continue;
    assert(!found.has(id),'AC ซ้ำ: '+id);
    found.set(id,line);
  }
  return found;
}
export function parsePlan(type:Type,text:string):Item[]{
  const {pattern,fields}=items[type];
  const list:Item[]=[];
  const seen=new Set<string>();
  for(const [heading,body] of headings(text)){
    const [id,...words]=heading.split(' ');
    assert(pattern.test(id)&&words.length,'ใช้หัวข้อแบบ ## '+items[type].sample+' ชื่องาน: '+heading);
    assert(!seen.has(id),'รหัสซ้ำ: '+id);
    const item:Item={id,title:words.join(' '),fields:{}};
    for(const field of fields){
      const line=body.split('\n').find(x=>x.startsWith('- '+field+':'));
      const value=line?.slice(field.length+3).trim();
      assert(value,id+' ขาด '+field);
      item.fields[field]=value;
    }
    for(const need of item.fields['ขึ้นกับ']==='ไม่มี'?[]:item.fields['ขึ้นกับ'].split(',').map(x=>x.trim()))
      assert(seen.has(need),id+' ต้องขึ้นกับงานที่อยู่ก่อนหน้า: '+need);
    seen.add(id);
    list.push(item);
  }
  assert(list.length,'ยังไม่มีงานย่อยในแผน');
  if(type==='EP'){
    const sprints=new Map<string,number[]>();
    for(const {id,fields:f} of list){
      assert(/^[1-9]\d*$/.test(f['แต้ม'])&&/^[1-9]\d*$/.test(f.Sprint),id+' แต้ม และ Sprint ต้องเป็นจำนวนเต็มบวก');
      sprints.set(f.Sprint,[...sprints.get(f.Sprint)??[],Number(f['แต้ม'])]);
    }
    for(const points of sprints.values())checkCapacity(points);
  }
  return list;
}
function check(type:Type,stage:Stage,texts:Record<string,string>){
  const text=texts[stage];
  assert(!/\bTODO\b/.test(text),'ยังมี TODO');
  if(stage==='analysis'||stage==='design'){
    const found=headings(text);
    for(const name of sections[stage][type])assert(found.get(name),'ขาดหัวข้อหรือเนื้อหา: '+name);
  }
  const wanted=new Set(criteria(texts.analysis).keys());
  if(stage==='analysis'){
    assert(wanted.size,'AC ต้องเขียนแบบ AC-01 เงื่อนไขที่ตรวจได้');
    for(const id of ids(texts.ticket))assert(wanted.has(id),'AC ใน analysis ขาด '+id+' จาก ticket');
    assert(headings(text).get('คำถามค้าง')==='ไม่มี','ยังมีคำถามค้าง ให้ถามเจ้าของงาน เมื่อครบแล้วเขียนว่า ไม่มี');
  }
  if(stage==='plan'){
    const covered=new Set<string>();
    for(const item of parsePlan(type,text))for(const id of ids(item.fields.AC)){
      assert(wanted.has(id),item.id+' อ้าง AC ที่ไม่มีใน analysis: '+id);
      covered.add(id);
    }
    for(const id of wanted)assert(covered.has(id),'แผนไม่ครอบคลุม '+id);
  }
  if(stage==='review'){
    for(const id of wanted){
      const lines=text.split('\n').filter(x=>x.startsWith('- '+id+' '));
      assert(lines.length===1&&/^- \S+ PASS · \S/.test(lines[0]),id+' ต้องมีหนึ่งบรรทัดแบบ - '+id+' PASS · หลักฐาน');
    }
  }
}
function template(key:string,stage:Stage,texts:Record<string,string>){
  const type=typeOf(key);
  const title='# '+key+' • '+stage+'\n\n';
  if(stage==='analysis'||stage==='design')
    return title+sections[stage][type].map(x=>'## '+x+'\n'+(x==='AC'?'AC-01 TODO':'TODO')+'\n').join('\n');
  if(stage==='plan')return title+'## '+items[type].sample+' TODO\n'+items[type].fields.map(x=>'- '+x+': '+(x==='ขึ้นกับ'?'ไม่มี':'TODO')).join('\n')+'\n';
  return title+[...criteria(texts.analysis).keys()].map(id=>'- '+id+' TODO').join('\n')+'\n';
}
function load(root:string,key:string){
  assert(keyPattern.test(key),'ใช้รหัสแบบ EP-001, EP-001/ST-001, EP-001/ST-001/TK-001, TK-001 หรือ BUG-001');
  assert(existsSync(ticketPath(root,key)),'ไม่พบ tickets/'+key+'.md');
  const texts:Record<string,string>={ticket:read(ticketPath(root,key))};
  assert(texts.ticket.trim(),'ticket ว่าง');
  for(const stage of ['analysis','design','plan','review']){
    const path=join(workPath(root,key),stage+'.md');
    if(existsSync(path))texts[stage]=read(path);
  }
  const path=join(workPath(root,key),'approvals.json');
  const approvals:Partial<Record<Gate,string>>=existsSync(path)?JSON.parse(read(path)):{};
  return {texts,approvals};
}
// A gate covers every file up to it, so a later edit makes its approval stale.
function revision(key:string,gate:Gate,texts:Record<string,string>){
  const names=['ticket','analysis','design','plan','review'];
  return createHash('sha256').update(JSON.stringify([key,...names.slice(0,names.indexOf(gate)+1).map(x=>texts[x])])).digest('hex').slice(0,12);
}
function children(root:string,key:string,texts:Record<string,string>){
  const planned=parsePlan(typeOf(key),texts.plan).map(x=>key+'/'+x.id);
  // Bugs found after the split also block their parent.
  const dir=join(root,'tickets',key);
  const found=existsSync(dir)?readdirSync(dir).filter(x=>x.endsWith('.md')).map(x=>key+'/'+x.slice(0,-3)).filter(x=>keyPattern.test(x)):[];
  return [...new Set([...planned,...found])];
}
const bundlePath=(key:string)=>'work/'+key+'/'+key.split('/').at(-1)+'.md';

export function inspect(root:string,key:string):Report{
  const {texts,approvals}=load(root,key);
  const type=typeOf(key);
  const parent=type==='EP'||type==='ST';
  for(const stage of ['analysis','design','plan','review'] as const){
    const file='work/'+key+'/'+stage+'.md';
    const report:Report={key,state:stage.toUpperCase() as State,file,problems:[]};
    if(stage==='review'&&parent){
      const list=children(root,key,texts);
      const open=list.filter(x=>!existsSync(ticketPath(root,x))||inspect(root,x).state!=='DONE');
      if(open.length)return {key,state:'CHILDREN',problems:[],children:open};
    }
    if(stage==='review'&&!parent&&texts.review===undefined)
      return {key,state:'BUILD',file,problems:[],bundle:bundlePath(key)};
    if(texts[stage]===undefined)return {...report,problems:['ยังไม่มีไฟล์']};
    try{check(type,stage,texts)}catch(e){return {...report,problems:[(e as Error).message]}}
    // Task and Bug are small, so approving the plan also approves the design.
    if(stage==='analysis'||stage==='design'&&!parent)continue;
    const current=revision(key,stage,texts);
    if(approvals[stage]!==current)
      return {...report,problems:approvals[stage]?['ไฟล์เปลี่ยนหลังอนุมัติ ต้องอนุมัติใหม่']:[],approve:{gate:stage,revision:current}};
  }
  return {key,state:'DONE',problems:[]};
}
// Create only the file for the current stage. Existing files are never overwritten.
export function next(root:string,key:string):Report{
  const report=inspect(root,key);
  if(report.file&&!existsSync(join(root,report.file))){
    mkdirSync(workPath(root,key),{recursive:true});
    const stage=(report.state==='BUILD'?'review':report.state.toLowerCase()) as Stage;
    if(report.state!=='BUILD')writeFileSync(join(root,report.file),template(key,stage,load(root,key).texts),{flag:'wx'});
  }
  return report;
}
export function startReview(root:string,key:string){
  const report=inspect(root,key);
  assert(report.state==='BUILD','ยังไม่ถึงขั้นตรวจผล: '+report.state);
  writeFileSync(join(root,report.file!),template(key,'review',load(root,key).texts),{flag:'wx'});
  return report.file!;
}
export function approve(root:string,key:string,gate:string,expected:string){
  const report=inspect(root,key);
  assert(report.approve?.gate===gate,'ยังอนุมัติ '+gate+' ไม่ได้ สถานะคือ '+report.state);
  assert(report.approve.revision===expected,'revision ไม่ตรง ให้รัน next แล้วอ่านใหม่');
  const {texts,approvals}=load(root,key);
  const created:string[]=[];
  if(gate==='plan'){
    const type=typeOf(key);
    if(type==='EP'||type==='ST'){
      const lines=criteria(texts.analysis);
      for(const {id,title,fields} of parsePlan(type,texts.plan)){
        const path=ticketPath(root,key+'/'+id);
        if(existsSync(path))continue;
        mkdirSync(dirname(path),{recursive:true});
        writeFileSync(path,['# '+key+'/'+id+' '+title,'','## Description',fields['งาน'],'','## AC',...[...ids(fields.AC)].map(x=>lines.get(x)!),'','## ขึ้นกับ',fields['ขึ้นกับ'],''].join('\n'),{flag:'wx'});
        created.push('tickets/'+key+'/'+id+'.md');
      }
    }else{
      // delivery.ts reads this file as its ticket, so the coding agent receives the approved design and plan.
      const body=['ทำตามแผนที่อนุมัติแล้วทีละ SUB เขียน test ให้ fail ก่อน แล้วแก้ให้ผ่าน ห้ามทำนอกแผน ถ้าแผนผิดให้หยุดและรายงาน',texts.ticket,texts.analysis,texts.design,texts.plan].join('\n\n');
      assert(body.trim().length<24000,'งานใหญ่เกินไป ให้แบ่ง Task');
      writeFileSync(join(root,bundlePath(key)),body);
      created.push(bundlePath(key));
    }
  }
  writeFileSync(join(workPath(root,key),'approvals.json'),JSON.stringify({...approvals,[gate]:expected},null,2));
  return created;
}
export function list(root:string){
  const keys:string[]=[];
  const walk=(prefix:string)=>{
    const dir=join(root,'tickets',prefix);
    if(!existsSync(dir))return;
    for(const entry of readdirSync(dir,{withFileTypes:true})){
      if(entry.isDirectory())walk(prefix+entry.name+'/');
      else if(entry.name.endsWith('.md')&&keyPattern.test(prefix+entry.name.slice(0,-3)))keys.push(prefix+entry.name.slice(0,-3));
    }
  };
  walk('');
  return keys.sort();
}
function reading({key,approve}:Report){
  const files=approve!.gate==='review'?['review']:approve!.gate==='design'?['analysis','design']:/^(TK|BUG)$/.test(typeOf(key))?['analysis','design','plan']:['plan'];
  return files.map(x=>'work/'+key+'/'+x+'.md').join(', ');
}
function show(r:Report){
  console.log(r.key+' · '+r.state);
  for(const problem of r.problems)console.log('- '+problem);
  if(r.approve)return console.log('ให้คนอ่าน '+reading(r)+(r.approve.gate==='review'&&r.key.match(/(TK|BUG)-\d+$/)?' และ diff ของโค้ด':'')+' แล้วรันเองใน Terminal:\nnpm run work -- approve '+r.key+' '+r.approve.gate+' '+r.approve.revision);
  if(r.state==='BUILD')return console.log('ทำตาม '+r.bundle+' (ให้ AI ใน repo แอปทำ: ดูหัวข้อ build ใน task.md)\nหรือให้ AI ทำใน worktree แยก: npm run delivery -- preview '+r.bundle+'\nเสร็จแล้ว: npm run work -- review '+r.key);
  if(r.children)return console.log('งานลูกที่ยังไม่จบ:\n'+r.children.map(x=>'- '+x).join('\n'));
  if(r.file)console.log('แก้ไฟล์ '+r.file+' ตาม .agents/skills/ai-workflow/SKILL.md');
}
if(import.meta.main){
  try{
    const [action,key,gate,expected]=process.argv.slice(2);
    const root=process.cwd();
    if(action==='next')show(next(root,key??''));
    else if(action==='review')console.log('กรอก '+startReview(root,key??''));
    else if(action==='approve'){
      // A speed bump against an agent approving its own work, not a security boundary.
      assert(process.stdin.isTTY,'การอนุมัติต้องให้คนรันเองใน Terminal');
      for(const path of approve(root,key??'',gate??'',expected??''))console.log('สร้าง '+path);
      show(next(root,key));
    }else if(action==='status')for(const k of list(root)){
      let state:string;
      try{state=inspect(root,k).state}catch(e){state='ERROR · '+(e as Error).message}
      console.log(k+' · '+state);
    }else throw Error('ใช้ next KEY, approve KEY GATE REVISION, review KEY หรือ status');
  }catch(e){console.error(e instanceof Error?e.message:'Failed');process.exitCode=1}
}
