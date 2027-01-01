// One folder per Epic, Story, Task or Bug: ticket -> spec -> design -> diagram -> plan -> review. Never calls AI, Jira or Git.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {checkCapacity,nextId} from './policy.ts';

type Type='EP'|'ST'|'TK'|'BUG';
const stages=['spec','design','diagram','plan','review'] as const;
type Stage=typeof stages[number];
type Gate='design'|'plan'|'review';
export type State='SPEC'|'DESIGN'|'DIAGRAM'|'PLAN'|'BUILD'|'CHILDREN'|'REVIEW'|'DONE'|'ERROR';
export interface Report {key:string;state:State;file?:string;problems:string[];approve?:{gate:Gate;revision:string};children?:string[];open?:string[];bundle?:string}
interface Saved {approvals:Partial<Record<Gate,string>>;done:Record<string,string>;history:{at:string;text:string}[]}
interface Item {id:string;title:string;fields:Record<string,string>}

const keyPattern=/^(EP-\d{3,}(\/ST-\d{3,}(\/(TK|BUG)-\d{3,})?|\/(TK|BUG)-\d{3,})?|(TK|BUG)-\d{3,})$/;
const idPattern=/\b(?:AC|N?FR)-\d+(?:\.\d+)?\b/g;
const code=['ทางเลือก','แนวทางที่เลือก','ไฟล์ที่แก้','การทดสอบ','ความเสี่ยงและการย้อนกลับ'];
// Required headings and the hint placed under each one in a new file.
const sections:Record<'spec'|'design',Record<Type,string[]>>={
  spec:{
    EP:['Description','Objective','ผู้ใช้','ขอบเขต','AC','คำถามค้าง'],
    ST:['Description','Objective','AC','กรณีผิดพลาด','คำถามค้าง'],
    TK:['Description','Objective','Root cause','โค้ดปัจจุบัน','AC','คำถามค้าง'],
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
const workPath=(root:string,key:string)=>join(root,'work',key);
const ticketPath=(root:string,key:string)=>join(workPath(root,key),'ticket.md');
const isParent=(key:string)=>/^(EP|ST)$/.test(typeOf(key));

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
function criteria(spec:string){
  const found=new Map<string,string>();
  for(const line of (headings(spec).get('AC')??'').split('\n')){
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
// Code and documents are reviewed together, so neither can be forgotten.
const reviewed=(type:Type)=>type==='EP'||type==='ST'?['เอกสารที่อัปเดต']:['โค้ดที่เปลี่ยน','เอกสารที่อัปเดต'];
function check(type:Type,stage:Stage,texts:Record<string,string>){
  const text=texts[stage];
  assert(!/\bTODO\b/.test(text),'ยังมี TODO');
  if(stage==='spec'||stage==='design'){
    const found=headings(text);
    for(const name of sections[stage][type])assert(found.get(name),'ขาดหัวข้อหรือเนื้อหา: '+name);
  }
  if(stage==='diagram'){
    const chart=text.match(/^(```|~~~)mermaid\n([\s\S]*?)^\1/m)?.[2].trim();
    assert(chart&&chart.includes('\n'),'diagram.md ต้องมีแผนภาพ mermaid');
  }
  if(stage==='spec'&&type==='BUG')
    assert(/[\w.-]+\.\w+:\d+/.test(headings(text).get('Root cause')!),'Root cause ต้องอ้างหลักฐานแบบ ไฟล์:บรรทัด');
  const wanted=new Set(criteria(texts.spec).keys());
  if(stage==='spec'){
    assert(wanted.size,'AC ต้องเขียนแบบ AC-01 เงื่อนไขที่ตรวจได้');
    for(const id of ids(texts.ticket))assert(wanted.has(id),'AC ใน spec ขาด '+id+' จาก ticket');
    assert(headings(text).get('คำถามค้าง')==='ไม่มี','ยังมีคำถามค้าง ให้ถามเจ้าของงาน เมื่อครบแล้วเขียนว่า ไม่มี');
  }
  if(stage==='plan'){
    const covered=new Set<string>();
    for(const item of parsePlan(type,text))for(const id of ids(item.fields.AC)){
      assert(wanted.has(id),item.id+' อ้าง AC ที่ไม่มีใน spec: '+id);
      covered.add(id);
    }
    for(const id of wanted)assert(covered.has(id),'แผนไม่ครอบคลุม '+id);
  }
  if(stage==='review'){
    for(const id of wanted){
      const lines=text.split('\n').filter(x=>x.startsWith('- '+id+' '));
      assert(lines.length===1&&/^- \S+ PASS · \S/.test(lines[0]),id+' ต้องมีหนึ่งบรรทัดแบบ - '+id+' PASS · หลักฐาน');
    }
    const found=headings(text);
    for(const name of reviewed(type))assert(found.get(name),'ขาดหัวข้อหรือเนื้อหา: '+name);
  }
}
function template(key:string,stage:Stage,texts:Record<string,string>){
  const type=typeOf(key);
  const title='# '+key+' • '+stage+'\n\n';
  if(stage==='spec'||stage==='design')
    return title+sections[stage][type].map(x=>'## '+x+'\n'+(x==='AC'?'AC-01 TODO':'TODO')+'\n').join('\n');
  if(stage==='diagram')return title+'```mermaid\nflowchart LR\n  TODO\n```\n';
  if(stage==='plan')return title+'## '+items[type].sample+' TODO\n'+items[type].fields.map(x=>'- '+x+': '+(x==='ขึ้นกับ'?'ไม่มี':'TODO')).join('\n')+'\n';
  return title+'## AC\n'+[...criteria(texts.spec).keys()].map(id=>'- '+id+' TODO\n').join('')+reviewed(type).map(x=>'\n## '+x+'\nTODO\n').join('');
}
const statePath=(root:string,key:string)=>join(workPath(root,key),'state.json');
function load(root:string,key:string){
  assert(keyPattern.test(key),'ใช้รหัสแบบ EP-001, EP-001/ST-001, EP-001/ST-001/TK-001, TK-001 หรือ BUG-001');
  assert(existsSync(ticketPath(root,key)),'ไม่พบ work/'+key+'/ticket.md');
  const texts:Record<string,string>={ticket:read(ticketPath(root,key))};
  assert(texts.ticket.trim(),'ticket ว่าง');
  for(const stage of stages){
    const path=join(workPath(root,key),stage+'.md');
    if(existsSync(path))texts[stage]=read(path);
  }
  const path=statePath(root,key);
  const saved:Saved=existsSync(path)?JSON.parse(read(path)):{approvals:{},done:{},history:[]};
  return {texts,saved};
}
function record(root:string,key:string,saved:Saved,text:string){
  saved.history.push({at:new Date().toISOString(),text:text.replace(/\s+/g,' ').trim()});
  writeFileSync(statePath(root,key),JSON.stringify(saved,null,2)+'\n');
}
// A gate covers every file up to it, so a later edit makes its approval stale.
function revision(key:string,gate:Gate,texts:Record<string,string>){
  const names=['ticket',...stages];
  return createHash('sha256').update(JSON.stringify([key,...names.slice(0,names.indexOf(gate==='design'?'diagram':gate)+1).map(x=>texts[x])])).digest('hex').slice(0,12);
}
function children(root:string,key:string,texts:Record<string,string>){
  const planned=parsePlan(typeOf(key),texts.plan).map(x=>key+'/'+x.id);
  // Bugs found after the split also block their parent.
  const found=list(root).filter(x=>dirname(x)===key);
  return [...new Set([...planned,...found])];
}
const bundlePath=(key:string)=>'work/'+key+'/'+key.split('/').at(-1)+'.md';

export function inspect(root:string,key:string):Report{
  const {texts,saved:{approvals,done}}=load(root,key);
  const type=typeOf(key);
  const parent=isParent(key);
  for(const stage of stages){
    const file='work/'+key+'/'+stage+'.md';
    const report:Report={key,state:stage.toUpperCase() as State,file,problems:[]};
    if(stage==='review'&&parent){
      const list=children(root,key,texts);
      const open=list.filter(x=>!existsSync(ticketPath(root,x))||inspect(root,x).state!=='DONE');
      if(open.length)return {key,state:'CHILDREN',problems:[],children:open};
    }
    if(stage==='review'&&!parent&&texts.review===undefined)
      return {key,state:'BUILD',file,problems:[],bundle:bundlePath(key),open:subs(key,texts).filter(x=>!done[x])};
    if(texts[stage]===undefined)return {...report,problems:['ยังไม่มีไฟล์']};
    try{check(type,stage,texts)}catch(e){return {...report,problems:[(e as Error).message]}}
    // The design is approved together with its diagram. Task and Bug are small, so their plan covers both.
    if(stage==='spec'||stage==='design'||stage==='diagram'&&!parent)continue;
    const gate=stage==='diagram'?'design':stage;
    const current=revision(key,gate,texts);
    if(approvals[gate]!==current)
      return {...report,problems:approvals[gate]?['ไฟล์เปลี่ยนหลังอนุมัติ ต้องอนุมัติใหม่']:[],approve:{gate,revision:current}};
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
const subs=(key:string,texts:Record<string,string>)=>parsePlan(typeOf(key),texts.plan).map(x=>x.id);
export function startReview(root:string,key:string){
  const report=inspect(root,key);
  assert(report.state==='BUILD','ยังไม่ถึงขั้นตรวจผล: '+report.state);
  const {texts,saved}=load(root,key);
  const open=subs(key,texts).filter(x=>!saved.done[x]);
  assert(!open.length,'งานย่อยยังไม่จบ: '+open.join(', '));
  writeFileSync(join(root,report.file!),template(key,'review',texts),{flag:'wx'});
  return report.file!;
}
export function done(root:string,key:string,sub:string,evidence:string){
  const {state}=inspect(root,key);
  assert(state==='BUILD','ปิดงานย่อยได้เฉพาะขั้น BUILD สถานะคือ '+state);
  const {texts,saved}=load(root,key);
  assert(subs(key,texts).includes(sub),'ไม่พบ '+sub+' ในแผน');
  assert(evidence.trim(),'ใส่หลักฐาน เช่น ผล test');
  saved.done[sub]=evidence;
  record(root,key,saved,sub+' เสร็จ · '+evidence);
}
export function note(root:string,key:string,text:string){
  assert(text.trim(),'ใส่ข้อความ');
  record(root,key,load(root,key).saved,text);
}
// A bug found on the way gets its own folder beside the work that revealed it and keeps the parent open.
export function bug(root:string,key:string,title:string){
  const {saved}=load(root,key);
  assert(title.trim(),'ใส่อาการของบั๊ก');
  const parent=isParent(key)?key:key.includes('/')?dirname(key):'';
  const id=nextId(list(root),'BUG',parent);
  mkdirSync(workPath(root,id),{recursive:true});
  writeFileSync(ticketPath(root,id),'# '+id+' '+title.trim()+'\n\n## Description\n'+title.trim()+'\n\nพบระหว่างทำ: '+key+'\n',{flag:'wx'});
  record(root,key,saved,'พบ '+id+' · '+title);
  return id;
}
export function approve(root:string,key:string,gate:string,expected:string){
  const report=inspect(root,key);
  assert(report.approve?.gate===gate,'ยังอนุมัติ '+gate+' ไม่ได้ สถานะคือ '+report.state);
  assert(report.approve.revision===expected,'revision ไม่ตรง ให้รัน next แล้วอ่านใหม่');
  const {texts,saved}=load(root,key);
  const created:string[]=[];
  if(gate==='plan'){
    const type=typeOf(key);
    if(isParent(key)){
      const lines=criteria(texts.spec);
      for(const {id,title,fields} of parsePlan(type,texts.plan)){
        const path=ticketPath(root,key+'/'+id);
        if(existsSync(path))continue;
        mkdirSync(dirname(path),{recursive:true});
        writeFileSync(path,['# '+key+'/'+id+' '+title,'','## Description',fields['งาน'],'','## AC',...[...ids(fields.AC)].map(x=>lines.get(x)!),'','## ขึ้นกับ',fields['ขึ้นกับ'],''].join('\n'),{flag:'wx'});
        created.push('work/'+key+'/'+id+'/ticket.md');
      }
    }else{
      // delivery.ts reads this file as its ticket, so the coding agent receives the approved design and plan.
      const body=['ทำตามแผนที่อนุมัติแล้วทีละ SUB เขียน test ให้ fail ก่อน แล้วแก้ให้ผ่าน ห้ามทำนอกแผน ถ้าแผนผิดให้หยุดและรายงาน',texts.ticket,texts.spec,texts.design,texts.diagram,texts.plan].join('\n\n');
      assert(body.trim().length<24000,'งานใหญ่เกินไป ให้แบ่ง Task');
      writeFileSync(join(root,bundlePath(key)),body);
      created.push(bundlePath(key));
    }
    // A changed plan must be built again.
    saved.done={};
  }
  saved.approvals[gate as Gate]=expected;
  record(root,key,saved,'อนุมัติ '+gate+' '+expected);
  return created;
}
export function list(root:string){
  const keys:string[]=[];
  const walk=(prefix:string)=>{
    const dir=join(root,'work',prefix);
    if(!existsSync(dir))return;
    for(const entry of readdirSync(dir,{withFileTypes:true})){
      const key=prefix+entry.name;
      if(!entry.isDirectory()||!keyPattern.test(key))continue;
      if(existsSync(ticketPath(root,key)))keys.push(key);
      walk(key+'/');
    }
  };
  walk('');
  return keys.sort();
}
function summary(root:string,key:string){
  const {texts,saved}=load(root,key);
  const spec=headings(texts.spec??''),design=headings(texts.design??'');
  let report:Report;
  try{report=inspect(root,key)}catch(e){report={key,state:'ERROR',problems:[(e as Error).message]}}
  const title=texts.ticket.match(/^# (.+)$/m)?.[1].replace(key,'').trim()||key;
  let progress='';
  try{
    if(!isParent(key)&&saved.approvals.plan){const all=subs(key,texts);progress=all.filter(x=>saved.done[x]).length+'/'+all.length+' SUB'}
  }catch{/* The plan is being edited. */}
  return {title,report,saved,progress,spec,design};
}
const cell=(text:string)=>text.replace(/\s+/g,' ').replaceAll('|','\\|');
const day=(at:string)=>at.slice(0,10);
function following({state,approve,children,file,problems,open}:Report){
  if(state==='DONE')return 'ไม่มี ตรวจรับแล้ว';
  if(state==='ERROR')return problems.join(', ');
  if(approve)return 'รอเจ้าของงานอนุมัติ '+approve.gate+(problems.length?' ใหม่':'');
  if(children)return 'ทำงานลูก: '+children.join(', ');
  if(state==='BUILD')return open!.length?'เขียน test และโค้ดของ '+open![0]:'เริ่ม review';
  return 'เขียน '+file!.split('/').at(-1)+(problems.length?' · '+problems.join(', '):'');
}
function log(saved:Saved){return saved.history.length?saved.history.map(x=>'- '+day(x.at)+' · '+x.text).join('\n'):'- ยังไม่มี'}
const generated='<!-- สร้างโดย npm run work ห้ามแก้ด้วยมือ -->\n';
// Status and wiki pages are views of the work folders. Rewriting them never loses anything.
export function refresh(root:string){
  const rows=list(root).map(key=>({key,...summary(root,key)}));
  for(const {key,title,report,progress,saved} of rows){
    writeFileSync(join(workPath(root,key),'status.md'),generated+['# '+key+' '+title,'','- สถานะ: **'+report.state+'**'+(progress?' · '+progress:''),'- ขั้นต่อไป: '+following(report),'','## ประวัติ',log(saved),''].join('\n'));
  }
  if(!rows.length)return;
  const wiki=join(root,'wiki');
  mkdirSync(wiki,{recursive:true});
  const link=(key:string)=>'['+key+'](../work/'+key+'/status.md)';
  writeFileSync(join(wiki,'README.md'),generated+['# Wiki','','|งาน|ชื่อ|สถานะ|ขั้นต่อไป|','|---|---|---|---|',
    ...rows.map(x=>'|'+[link(x.key),cell(x.title),x.report.state+(x.progress?' '+x.progress:''),cell(following(x.report))].join('|')+'|'),
    '','ความรู้จากงาน: [knowledge.md](knowledge.md)',''].join('\n'));
  const known=rows.filter(x=>x.saved.approvals.design||x.saved.approvals.plan);
  writeFileSync(join(wiki,'knowledge.md'),generated+['# ความรู้จากงานที่อนุมัติแล้ว','',
    ...known.flatMap(x=>['## '+x.key+' '+x.title,...[['Objective',x.spec],['Root cause',x.spec],['แนวทางที่เลือก',x.design]].flatMap(([name,from])=>{
      const text=(from as Map<string,string>).get(name as string);
      return text?['**'+name+'**','',text,'']:[];
    }),'เอกสาร: '+link(x.key),''])].join('\n'));
}
export function handoff(root:string,key:string){
  const {texts}=load(root,key);
  const {title,report,saved,progress,spec}=summary(root,key);
  const plan=report.state==='BUILD'?subs(key,texts).map(x=>'- ['+(saved.done[x]?'x':' ')+'] '+x+(saved.done[x]?' · '+saved.done[x]:'')):[];
  const file='work/'+key+'/handoff.md';
  const related=list(root).filter(x=>x.startsWith(key+'/')||read(ticketPath(root,x)).includes('\nพบระหว่างทำ: '+key+'\n')).map(x=>'- '+x+' · '+summary(root,x).report.state);
  writeFileSync(join(root,file),generated+['# ส่งต่อ '+key+' '+title,'','สร้างเมื่อ '+new Date().toISOString(),'',
    '## ตอนนี้อยู่ตรงไหน','- สถานะ: **'+report.state+'**'+(progress?' · '+progress:''),'- ขั้นต่อไป: '+following(report),'- เริ่มด้วย: `npm run work -- next '+key+'`',...plan,'',
    '## Objective',spec.get('Objective')??spec.get('Root cause')??'ยังไม่ได้วิเคราะห์','',
    '## AC',spec.get('AC')??'ยังไม่มี','',
    '## คำถามค้าง',spec.get('คำถามค้าง')??'ยังไม่ได้วิเคราะห์','',
    ...(related.length?['## งานลูกและบั๊กที่พบ',...related,'']:[]),
    ...(texts.review?['## โค้ดที่เปลี่ยน',headings(texts.review).get('โค้ดที่เปลี่ยน')??'ดู review.md ของงานลูก','']:[]),
    '## อ่านต่อ',...['ticket',...stages].filter(x=>texts[x]!==undefined).map(x=>'- ['+x+'.md]('+x+'.md)'),'',
    '## ประวัติและสิ่งที่ผู้รับต้องรู้',log(saved),''].join('\n'));
  return file;
}
function reading({key,approve}:Report){
  const files=approve!.gate==='review'?['review']:approve!.gate==='design'?['spec','design','diagram']:isParent(key)?['plan']:['spec','design','diagram','plan'];
  return files.map(x=>'work/'+key+'/'+x+'.md').join(', ');
}
function show(r:Report){
  console.log(r.key+' · '+r.state);
  for(const problem of r.problems)console.log('- '+problem);
  if(r.approve)return console.log('ให้คนอ่าน '+reading(r)+(r.approve.gate==='review'&&r.key.match(/(TK|BUG)-\d+$/)?' และ diff ของโค้ด':'')+' แล้วรันเองใน Terminal:\nnpm run work -- approve '+r.key+' '+r.approve.gate+' '+r.approve.revision);
  if(r.state==='BUILD'&&!r.open!.length)return console.log('งานย่อยครบแล้ว: npm run work -- review '+r.key);
  if(r.state==='BUILD')return console.log('ทำตาม '+r.bundle+' (ให้ AI ใน repo แอปทำ: ดูหัวข้อ build ใน task.md)\nหรือให้ AI ทำใน worktree แยก: npm run delivery -- preview '+r.bundle+'\nงานย่อยที่เหลือ: '+r.open!.join(', ')+'\nจบแล้ว: npm run work -- done '+r.key+' '+r.open![0]+' หลักฐาน');
  if(r.children)return console.log('งานลูกที่ยังไม่จบ:\n'+r.children.map(x=>'- '+x).join('\n'));
  if(r.file)console.log('แก้ไฟล์ '+r.file+' ตาม .agents/skills/ai-workflow/SKILL.md');
}
if(import.meta.main){
  try{
    const [action,key='',...rest]=process.argv.slice(2);
    const root=process.cwd();
    const text=rest.join(' ');
    if(action==='next')show(next(root,key));
    else if(action==='review')console.log('กรอก '+startReview(root,key));
    else if(action==='done'){done(root,key,rest[0]??'',rest.slice(1).join(' '));show(inspect(root,key))}
    else if(action==='note')note(root,key,text);
    else if(action==='bug')console.log('สร้าง work/'+bug(root,key,text)+'/ticket.md');
    else if(action==='handoff')console.log('สร้าง '+handoff(root,key));
    else if(action==='approve'){
      // A speed bump against an agent approving its own work, not a security boundary.
      assert(process.stdin.isTTY,'การอนุมัติต้องให้คนรันเองใน Terminal');
      for(const path of approve(root,key,rest[0]??'',rest[1]??''))console.log('สร้าง '+path);
      show(next(root,key));
    }else if(action==='status'||action==='wiki')for(const k of list(root)){
      const {report,progress}=summary(root,k);
      console.log(k+' · '+report.state+(progress?' · '+progress:'')+(report.state==='ERROR'?' · '+report.problems.join():''));
    }else throw Error('ใช้ next KEY, done KEY SUB หลักฐาน, bug KEY อาการ, note KEY ข้อความ, review KEY, approve KEY GATE REVISION, handoff KEY, status หรือ wiki');
    refresh(root);
  }catch(e){console.error(e instanceof Error?e.message:'Failed');process.exitCode=1}
}
