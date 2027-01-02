// Inspect the selected workspace without invoking an AI agent or contacting Jira.
import {lstatSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {validate} from './validate.ts';

const metadata=(path:string)=>lstatSync(path,{throwIfNoEntry:false});
const read=(path:string)=>metadata(path)?.isFile()?readFileSync(path,'utf8'):undefined;

export function status(root:string) {
  try {
    const brief=read(join(root,'brief.md'));
    if (brief===undefined) return 'MISSING_BRIEF · ระบุไฟล์ brief.md';
    if (!brief.trim()) return 'EMPTY_BRIEF · เพิ่มรายละเอียดงานใน brief.md';
    const dir=join(root,'planning');
    const info=metadata(dir);
    if (!info) return 'NO_PLAN · รัน npm run plan หรือสั่ง AI ที่เปิดอยู่ว่า วางแผนตาม AGENTS.md';
    if (!info.isDirectory()) return 'INCOMPLETE · ตรวจโฟลเดอร์ planning/';
    const snapshot=read(join(dir,'brief.md'));
    if (!snapshot?.trim()) return 'INCOMPLETE · ตรวจ planning/brief.md';
    if (snapshot!==brief) return 'STALE_BRIEF · เปรียบเทียบ brief.md กับ planning/brief.md ก่อนทำงานต่อ';
    for (const name of ['verification.md','flow-review.md','review.md']) {
      const result=read(join(dir,name));
      if (result?.trim() && (result.split(/\r?\n/)[0].trim()!=='PASS'||/\bFAIL\b/.test(result)))
        return 'BLOCKED_REVIEW · ตรวจ planning/'+name;
    }
    validate(dir,brief);
    return 'READY_FOR_REVIEW · ให้เจ้าของตรวจ planning/preview.md ก่อนอนุมัติ';
  } catch {
    // Never forward raw parser errors that might contain private brief content.
    return 'INCOMPLETE · ดูสาเหตุด้วย node scripts/validate.ts planning brief.md';
  }
}
if(import.meta.main) console.log(status(process.cwd()));
