import assert from 'node:assert/strict';
import test from 'node:test';
import {PLATE_HZ} from '../plate/plate-movement.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {PLATE_MAPS} from '../plate/plate-maps.js';
import {ZERO_MAPS} from '../plate/zero-maps.js';
import {runJungle} from './fixtures/jungle-run.mjs';
import {attestGlobPlay, beginRun, collectGlobSet, globEconomy, submitRun} from '../spacetimedb/src/glob-service.mjs';

const owner = 'runner';
const level = 'lost-heartway';
const abilities = {groundJump: true, groundDash: false, airJump: false, airDash: false, extraJumps: 4};

function table(key, index) {
  const rows = new Map();
  function save(row) { rows.set(row[key], structuredClone(row)); return row; }
  return {
    insert(row) { assert.ok(!rows.has(row[key]), 'duplicate primary key'); return save(row); },
    [key]: {find: id => structuredClone(rows.get(id)), update: save, delete: id => rows.delete(id)},
    ...(index ? {[index]: {filter: value => [...rows.values()].filter(row => row[index] === value)}} : {})
  };
}

function fixture() {
  const session = crypto.randomUUID(), nonce = crypto.randomUUID();
  const db = {
    worldAdmission: {sessionKey: {find: () => ({serial: 1n})}},
    worldSeat: {id: {find: () => ({body: '{"lastSeen":0}'})}},
    globPlayer: table('owner'), globRun: table('owner'), globJumpUnlock: table('owner'),
    globCompletion: table('id', 'pendingOwner'), globFunding: table('reference', 'available'), globHumanProof: table('evidence'),
    globTrialEvidence: table('completionId'), globReserve: table('key'),currencyObjective:table('id'),currencyReceipt:table('id'),
  };
  db.globPlayer.insert({owner, balance: 9n, sets: 0n, mined: 0n, latest: '', abilities: 1});
  db.globJumpUnlock.insert({owner, pickups: 4});
  db.globReserve.insert({key: 1, remaining: 0n});
  const tx = {sender: {toHexString: () => owner}, timestamp: {microsSinceUnixEpoch: 0n}, env: {}, db};
  return {session, nonce, tx};
}

test('the final contact preserves map ticks, replay rules and starting inventory without spending Globs', () => {
  const {session, nonce, tx} = fixture();
  const initial = globEconomy(tx, session);
  assert.equal(beginRun(tx, session, nonce, level).accepted, 0);
  // Original Lost Heartway centerline. The first input spans eight map ticks.
  // The last packet includes ten extra ticks after collection.
  const tape = [[2, 8, 1], [2, 1, 248], [6, 1, 1]];
  for (const ticks of [113, 98, 87, 89, 77, 79]) tape.push([2, 1, ticks], [6, 1, 1]);
  tape.push([2, 1, 108]);
  const packet = (offset, runs) => JSON.stringify({physicsRevision: 3, startTick: 21, abilities, runs, offset});
  tx.timestamp.microsSinceUnixEpoch = 10_000_000n;
  const first = packet(0, tape.slice(0, 3));
  assert.equal(submitRun(tx, session, nonce, first).accepted, 250);
  assert.equal(submitRun(tx, session, nonce, first).accepted, 250);
  const last = packet(250, tape.slice(3));
  const receipt = submitRun(tx, session, nonce, last);
  assert.equal(receipt.steps, '897');
  assert.deepEqual(receipt.performance, {
    objective: 'subgame-zero.all-globs', rulesVersion: 1, levelId: level, terrainRevision: 1, physicsRevision: 3,
    startTick: '21', elapsedTicks: '904', ticksPerSecond: PLATE_HZ, startingAbilities: abilities, startingMagnetShield: false,
  });
  assert.equal(receipt.status, 'awaiting_human_proof');
  assert.equal(receipt.minedUnits, '0');
  assert.equal(receipt.miningTransfer, null);
  assert.deepEqual(submitRun(tx, session, nonce, last), receipt);
  assert.deepEqual(beginRun(tx, session, nonce, level), receipt);
  assert.deepEqual(collectGlobSet(tx, session, receipt.completionId), receipt);
  const after = globEconomy(tx, session);
  assert.deepEqual(after.latest, receipt);
  assert.equal(after.completedSets, '1');
  assert.equal(after.balance, initial.balance);
  assert.equal(after.unminedFundedUnits, initial.unminedFundedUnits);
  assert.equal(tx.db.globJumpUnlock.owner.find(owner).pickups, 6);

  const verifier = {...tx, env: {GLOB_PLAY_VERIFIER: 'verifier'}, sender: {toHexString: () => 'verifier'}};
  const attestation = JSON.stringify({completionId: receipt.completionId, evidence: 'verified-play'});
  const verified = attestGlobPlay(verifier, attestation);
  assert.equal(verified.status, 'awaiting_reserve');
  assert.equal(tx.db.currencyObjective.id.find(JSON.stringify([owner,receipt.performance.objective])).total,1n);
  assert.equal(verified.miningTransfer, null);
  assert.deepEqual(verified.performance, receipt.performance);
  assert.deepEqual(globEconomy(tx, session).pending, [verified]);
  tx.db.globFunding.insert({reference: 'lot-1', remaining: 20n, unitsPerSet: 3n, opened: 0n, available: true});
  tx.db.globReserve.key.update({key: 1, remaining: 20n});
  const paid = collectGlobSet(tx, session, receipt.completionId);
  assert.deepEqual(paid.miningTransfer, {
    id: 'mining/' + receipt.completionId, unit: 'gravy-globs', units: '3', fundingRef: 'lot-1', creditedOwner: owner,
  });
  assert.deepEqual(paid.performance, receipt.performance);
  assert.deepEqual(attestGlobPlay(verifier, attestation), paid);
  assert.deepEqual(collectGlobSet(tx, session, receipt.completionId), paid);
  assert.equal(globEconomy(tx, session).balance, '12');
  assert.equal(globEconomy(tx, session).unminedFundedUnits, '17');
  assert.equal(globEconomy(tx, session).unminedPrintedUnits, '17');
});

test('old receipts retain their credited balance and expose missing timing evidence', () => {
  const {session, nonce, tx} = fixture();
  const id = owner + '/' + nonce;
  tx.db.globCompletion.insert({id, owner, nonce, level, at: 0n, count: 8, steps: 897n,
    initialSkills: 1, skillsCorroborated: true, humanEvidence: 'old-proof', fundingRef: 'old-allocation',
    minedUnits: 9n, pendingOwner: ''});
  tx.db.globPlayer.owner.update({...tx.db.globPlayer.owner.find(owner), latest: id, sets: 1n, mined: 1n});
  const receipt = collectGlobSet(tx, session, id);
  assert.equal(receipt.performance, null);
  assert.equal(receipt.status, 'mined');
  assert.equal(receipt.minedUnits, '9');
  assert.deepEqual(receipt.miningTransfer, {id: 'mining/' + id, unit: 'gravy-globs', units: '9',
    fundingRef: 'old-allocation', creditedOwner: owner});
  assert.equal(receipt.steps, '897');
  assert.deepEqual(beginRun(tx, session, nonce, level), receipt);
  assert.deepEqual(globEconomy(tx, session).latest, receipt);
  assert.equal(globEconomy(tx, session).balance, '9');
  assert.equal(tx.db.globTrialEvidence.completionId.find(id), undefined);
});

test('legacy and shared jungle controls earn the same nine Globs in their respective terrain classes',()=>{
  for(const [maps,terrainRevision] of [[ZERO_MAPS,2],[PLATE_MAPS,15]]){
    const {session,nonce,tx}=fixture();
    const level='safeside-jungle';
    let proof;
    const game=createPlateGame(null,{maps,onGlobTrial:trial=>{proof=trial.proof;}});
    game.start({mode:'play',mapId:level});
    runJungle(game);
    game.destroy();
    assert.ok(proof);
    assert.equal(beginRun(tx,session,nonce,level).accepted,0);
    tx.timestamp.microsSinceUnixEpoch=25_000_000n;
    let offset=0,receipt;
    for(const run of proof.runs){
      receipt=submitRun(tx,session,nonce,JSON.stringify({...proof,runs:[run],offset}));
      offset+=run[2];
      if(receipt.complete)break;
      assert.equal(receipt.accepted,offset);
    }
    assert.equal(receipt.total,9);
    assert.equal(receipt.steps,'2182');
    assert.equal(receipt.performance.terrainRevision,terrainRevision);
    assert.equal(receipt.minedUnits,'0');
  }
});
