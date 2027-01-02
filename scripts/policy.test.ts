import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nextId} from './policy.ts';
test('numbers are unique per type across every Epic and Story',()=>{
  const h=['EP-001','EP-002','EP-001/ST-001','EP-001/ST-001/TK-001','BUG-004'];
  assert.equal(nextId(h,'EP'),'EP-003');
  assert.equal(nextId(h,'ST','EP-002'),'EP-002/ST-002');
  assert.equal(nextId(h,'TK','EP-001/ST-001'),'EP-001/ST-001/TK-002');
  assert.equal(nextId(h,'TK'),'TK-002');
  assert.equal(nextId(h,'BUG','EP-001/ST-001'),'EP-001/ST-001/BUG-005');
  assert.throws(()=>nextId(h,'ST','EP-003'));
});
