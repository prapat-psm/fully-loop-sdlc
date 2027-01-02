import {test} from 'node:test';
import assert from 'node:assert/strict';
import {read,render,type Flow} from './workflow.ts';
const data=():Flow=>JSON.parse(read('scripts/booking.json'));
test('diagram',()=>assert.equal(render(data()),read('scripts/booking.md')));
test('cycle',()=>{const f=data();f.nodes.save[1].conflict='request';assert.throws(()=>render(f),/cycle/)});
test('orphan',()=>{const f=data();f.nodes.extra=['Unused',{}];assert.throws(()=>render(f),/unreachable/)});
test('race',()=>{const f=data();f.nodes.save[1].conflict='confirmed';assert.throws(()=>render(f),/fail-race/)});
test('coverage',()=>{const f=data();delete f.cases['fail-race'];assert.throws(()=>render(f),/untested/)});
