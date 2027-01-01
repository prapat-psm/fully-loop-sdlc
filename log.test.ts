import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {execute,redactor} from './log.ts';

test('keeps stdout, stderr and the exit code, without secrets',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'fl-log-'));
  t.after(()=>{rmSync(dir,{recursive:true,force:true});delete process.env.FL_TEST_TOKEN});
  process.env.FL_TEST_TOKEN='hunter2-hunter2';
  const shown:string[]=[],file=join(dir,'a.log');
  const script="console.log('ทดสอบ '+process.env.FL_TEST_TOKEN);console.error('พัง');process.stdout.write('last line');process.exitCode=3";
  assert.equal(await execute(dir,[process.execPath,'-e',script],file,x=>shown.push(x)),3);
  const log=readFileSync(file,'utf8');
  for(const text of ['ทดสอบ [REDACTED]','พัง','last line'])assert(log.includes(text),log);
  assert(!(log+shown.join()).includes('hunter2'));
});
test('a command that is not installed explains itself',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'fl-log-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const file=join(dir,'a.log');
  assert.equal(await execute(dir,['no-such-command-fl'],file,()=>{}),-1);
  assert.match(readFileSync(file,'utf8'),/Cannot start no-such-command-fl: ENOENT/);
});
test('removes common token formats and leaves normal output alone',()=>{
  const clean=redactor({});
  const fake='ghp_'+'a'.repeat(36);
  assert.equal(clean('push '+fake+' https://me:pass123@host/x Authorization: Bearer abcdefgh1234'),'push [REDACTED] https://me:[REDACTED]@host/x Authorization: Bearer [REDACTED]');
  const normal='at src/login.ts:12:5 http://localhost:3000/a@b commit 4fa6849983c0242682b03cb360d1cdbb6f29d650';
  assert.equal(clean(normal),normal);
});
