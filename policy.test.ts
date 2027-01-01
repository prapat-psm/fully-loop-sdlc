import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkCapacity,nextId} from './policy.ts';
test('Epic scopes and separate type counters',()=>{
  const h=['EP-001','EP-002','EP-001/ST-001','EP-001/ST-001/TK-001'];
  assert.equal(nextId(h,'EP'),'EP-003');
  assert.equal(nextId(h,'ST','EP-001'),'EP-001/ST-002');
  assert.equal(nextId(h,'ST','EP-002'),'EP-002/ST-001');
  assert.equal(nextId(h,'TK','EP-001/ST-001'),'EP-001/ST-001/TK-002');
  assert.equal(nextId(h,'BUG','EP-001/ST-001'),'EP-001/ST-001/BUG-001');
  assert.throws(()=>nextId(h,'ST','EP-003'));
});
test('21 SP inclusive',()=>{
  assert.equal(checkCapacity([2,3,3,13]),21);
  assert.throws(()=>checkCapacity([21,1]));
});
