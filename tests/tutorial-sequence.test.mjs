import test from 'node:test';
import assert from 'node:assert/strict';
import {runSequence,buildLedger,verifyLedger} from '../tools/tutorial-ledger.mjs';

test('the single numbered engine atlas stays reachable, reproducible and source-linked',async()=>{
  const result=await runSequence();
  assert.equal(result.visit.rooms,result.walk.rooms);
  assert(result.walk.admission.singleBoard&&result.walk.admission.local&&result.walk.admission.originalBody);
  assert(result.terrace.reentered);
  assert.notDeepEqual(result.walk.start,result.visit.parked);
  assert.equal(result.visit.keyboard.length,7);
  assert.equal(result.panels.length,27);
  assert.deepEqual(result.panels.filter(p=>p.locked).map(p=>p.id),['gear-1-at']);
  assert.equal(result.summary.links,result.visit.traveled);
  assert.equal(result.rat.returned,true);
  assert.equal(result.traversal.removed,true);
  assert.equal(result.traversal.placedAgain,true);
  assert.equal(result.feeds.restored,true);
  const content=buildLedger(result);
  assert.equal(content.match(/^### \d{3} · /gm).length,result.visit.rooms);
  assert.equal(content.match(/Original script\]/g).length,91);
  verifyLedger(content);
});
