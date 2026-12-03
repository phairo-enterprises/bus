import test from 'node:test';
import assert from 'node:assert/strict';
import {explainCustody, hashReplay, planPressureWave, replayBytes, recordReplayCheck, verifyCustodyInventory,
  verifyHistory} from '../axiom-gauge/custody.mjs';

const encoder = new TextEncoder();
const key = await crypto.subtle.generateKey('Ed25519', false, ['sign','verify']);
const subject = {objectId: 'world/plate/one', priority: 4, targetCopies: 2};
const community = id => ({id, kind: 'community'});
const network = id => ({id, kind: 'network'});

async function packet(holders, patch = {}) {
  const body = JSON.stringify({schema: 'axiom-custody-inventory/1', objectId: subject.objectId, complete: true,
    asOf: Date.now() - 1000, expiresAt: Date.now() + 60000, holders, ...patch});
  const signature = await crypto.subtle.sign('Ed25519', key.privateKey, encoder.encode(body));
  return {body, signature: Buffer.from(signature).toString('base64')};
}

test('only a verified inventory for this object supplies copy counts', async () => {
  const contents = await packet([community('holder-a'), community('holder-b'), network('node')]);
  const inventory = await verifyCustodyInventory(contents, key.publicKey);
  for (const unverified of [null, JSON.parse(contents.body), {...inventory}, {certified: true}]) {
    const score = explainCustody({...subject, inventory: unverified});
    assert.equal(score.communityCopies, null);
    assert.equal(score.neededNetworkCopies, null);
  }
  const elsewhere = explainCustody({...subject, objectId:'another', inventory});
  assert.equal(elsewhere.networkCopies, null);
  const scores = explainCustody({...subject, inventory});
  assert.deepEqual([scores.priority,scores.communityCopies,scores.networkCopies,scores.neededNetworkCopies], [4,2,1,0]);
  assert.equal(explainCustody({...subject, targetCopies:null, inventory}).neededNetworkCopies, null);
  const missing = await verifyCustodyInventory(await packet([]), key.publicKey);
  const deficit = explainCustody({...subject,inventory:missing});
  assert.equal(deficit.communityCopies, 0);
  assert.equal(deficit.additionalNetworkCopies, 2);
});

test('an unsigned change, duplicate holder, incomplete inventory, or expired snapshot cannot authorize proposals', async () => {
  const signed = await packet([community('a')]);
  await assert.rejects(verifyCustodyInventory({...signed, body:signed.body + ' '}, key.publicKey), /signature/);
  await assert.rejects(verifyCustodyInventory(await packet([network('a'),community('a')]), key.publicKey), /distinct/);
  for (const patch of [{complete:false},{asOf: Date.now() + 60000},{expiresAt: Date.now() - 100}]) {
    await assert.rejects(verifyCustodyInventory(await packet([], patch), key.publicKey), /current complete/);
  }
});

test('pressure waves respect the target, community custody, and the last known holder', async () => {
  const holders = [network('b'), network('a'), network('c'), community('person')];
  const inventory = await verifyCustodyInventory(await packet(holders), key.publicKey);
  const input = {...subject, inventory};
  const first = planPressureWave(input);
  assert.deepEqual(first.proposed, ['a']);
  assert.equal(first.retainedCustodians, 3);
  assert.deepEqual(planPressureWave(input), first);
  assert.deepEqual(planPressureWave(input,99).proposed, ['a','b']);
  assert.deepEqual(planPressureWave({...input,priority:null}).proposed, []);
  assert.deepEqual(planPressureWave({...input,inventory:null}).proposed, []);
  const lone = await verifyCustodyInventory(await packet([network('last')]), key.publicKey);
  assert.deepEqual(planPressureWave({...input, inventory:lone, targetCopies:0},99).proposed, []);
  const rest = await verifyCustodyInventory(await packet([community('person'),network('last-network')]), key.publicKey);
  const final = planPressureWave({...input, inventory:rest, targetCopies:0},99);
  assert.deepEqual(final.proposed,['last-network']);
  assert.equal(final.retainedCustodians, 1);
});

test('local replay receipts seal exact bytes, mismatches, and every preceding check', async () => {
  const bytes = Uint8Array.of(97,98,99,100);
  const expected = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
  assert.equal(await hashReplay(bytes.subarray(0,3)), expected);
  const first = await recordReplayCheck([], bytes.subarray(0,3), expected);
  const second = await recordReplayCheck(first, bytes, expected);
  assert.equal(first.length,1);
  assert.ok(Object.isFrozen(second[0]) && Object.isFrozen(second));
  assert.equal(first[0].observed, expected);
  assert.notEqual(second[1].observed,expected);
  assert.equal(second[1].previous,first[0].head);
  const head = second.at(-1).head;
  const restored = JSON.parse(JSON.stringify(second));
  assert.ok(await verifyHistory(restored, head));
  assert.equal(await verifyHistory(first, head), false);
  assert.equal(await verifyHistory(restored.slice(1)), false);
  restored[0].observed = second[1].observed;
  assert.equal(await verifyHistory(restored), false);
  await assert.rejects(recordReplayCheck(restored,bytes,expected), /prior receipt/);
  assert.throws(()=>{second[0].head = 'replacement';}, TypeError);
});

test('public submission commitments survive changes of audience, spending and projection order', async () => {
  const entry = {subject:'World’s Fastest', id:'entry-3', type:'review', categoryId:'camera', title:'Roll',
    description:'A full turn.', timeless:null, timely:0};
  const first = replayBytes({...entry, actor:'private-participant', donations:999});
  const second = replayBytes({...entry, supporters:100, contributions:[{receipt:'private-history'}]});
  const decoded = new TextDecoder().decode(first);
  assert.deepEqual(first, second);
  assert.doesNotMatch(decoded, /private|supporters|donations/);
  assert.equal(JSON.parse(decoded).timely, 0);
  assert.equal(JSON.parse(decoded).timeless, null);
  assert.notEqual(await hashReplay(first), await hashReplay(replayBytes({...entry,description:'Half turn.'})));
  const cited = {...entry,source:{outlet:'Game Desk', reference:'source://7'}};
  assert.notEqual(await hashReplay(first), await hashReplay(replayBytes(cited)));
  assert.notEqual(await hashReplay(replayBytes(cited)),
    await hashReplay(replayBytes({...cited,source:{...cited.source,reference:'source://8'}})));
  assert.deepEqual(replayBytes(JSON.parse(decoded)), first);
});
