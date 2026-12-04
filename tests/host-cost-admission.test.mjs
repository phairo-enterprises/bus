import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
import {joinWorld, leaveWorld, spectateWorld} from '../spacetimedb/src/world-service.mjs';
import {monthlyHostInvoice, recordAdmissionCost} from '../spacetimedb/src/host-cost-service.mjs';

function table(key = 'id') {
  const rows = new Map();
  const put = row => {
    rows.set(row[key], row);
    return row;
  };
  return {
    insert(row) {
      assert.equal(rows.has(row[key]), false);
      return put(row);
    },
    iter: () => rows.values(),
    [key]: {find: value => rows.get(value), update: put, delete: value => rows.delete(value)}
  };
}

function world() {
  const admissions = table('sessionKey');
  let serial = 0n;
  const hostCostEvent = table();
  hostCostEvent.auditKey = {find: key => Array.from(hostCostEvent.iter()).find(row => row.auditKey === key)};
  return {
    worldAdmission: {...admissions, insert: row => admissions.insert({...row, serial: ++serial})},
    worldSeat: table(), worldProfile: table('key'), worldWaitRooms: table(), worldCatalog: table(), worldLink: table(),
    hostCostEvent, hostCostMonth: table('key')
  };
}

test('one accepted seat keeps its original month and first committed UTF-8 body size through a lost reply', () => {
  const db = world(), player = 'a'.repeat(64), reader = 'b'.repeat(64), database = 'c'.repeat(64);
  const eventId = 'admission/0000000000000001', session = randomUUID(), name = 'Béa';
  const terms = {id: 'december-v1', effectiveFrom: '2026-11-01T00:00:00.000Z',
    issuer: 'world-owner', payer: 'service-sponsor', unit: 'USD', decimals: 2, seatSubunits: '3',
    peak: {startMinuteUTC: 1410, endMinuteUTC: 0, seatSubunits: '9', seatByteSubunits: '2'}};
  const env = {HOST_COST_TERMS: JSON.stringify(terms), HOST_COST_READER: reader};
  let now = Date.parse('2026-12-31T23:59:55Z');
  const transaction = sender => ({db, env, sender: {toHexString: () => sender},
    databaseIdentity: {toHexString: () => database}, timestamp: {microsSinceUnixEpoch: BigInt(now) * 1000n}});
  const calls = [];
  const record = (id, bytes) => {
    calls.push({id, bytes});
    recordAdmissionCost(transaction(player), id, bytes);
  };
  const join = (displayName = name, sessionId = session) => joinWorld(db, player, now, displayName, sessionId, '', record);
  const lookup = request => monthlyHostInvoice(transaction(reader), JSON.stringify(request));

  assert.equal(join('!!!').code, 'invalid_name');
  const first = join(), body = db.worldSeat.id.find(first.id).body;
  const bytes = Buffer.byteLength(body, 'utf8');
  assert.ok(bytes > body.length);
  assert.deepEqual(calls, [{id: eventId, bytes}]);
  const firstEvent = lookup({eventId});
  assert.equal(firstEvent.ok, true);
  assert.equal(firstEvent.event.seatStateBytes, bytes);
  assert.equal(firstEvent.event.payer, terms.payer);
  assert.equal(firstEvent.event.tariff, terms.id);
  assert.equal(firstEvent.event.band, 'peak');
  assert.equal(firstEvent.event.at, new Date(now).toISOString());
  const expectedCost = (9n + 2n * BigInt(bytes)).toString();
  assert.equal(firstEvent.event.subunits, expectedCost);
  for (const privateValue of [name, session, player]) assert.equal(JSON.stringify(firstEvent).includes(privateValue), false);
  assert.equal(JSON.stringify(first).includes(terms.payer), false);

  now += 7000;
  env.HOST_COST_TERMS = JSON.stringify({...terms, id: 'january-v2', payer: 'new-sponsor', seatSubunits: '99'});
  assert.equal(join().id, first.id);
  assert.equal(join('Different').code, 'join_conflict');
  assert.equal(join(name, randomUUID()).code, 'profile_busy');
  spectateWorld(db, now);
  assert.deepEqual(lookup({eventId}), firstEvent);
  const invoice = lookup({month: '2026-12', issuer: terms.issuer, payer: terms.payer, unit: terms.unit, decimals: terms.decimals});
  assert.equal(invoice.count, '1');
  assert.equal(invoice.totalSubunits, expectedCost);

  leaveWorld(db, player, now, session);
  assert.equal(join().code, 'join_ended');
  assert.deepEqual(calls, [{id: eventId, bytes}]);
  assert.deepEqual(lookup({eventId}), firstEvent);
});

test('an existing seat from before cost metering can rejoin without acquiring a retroactive cost', () => {
  const db = world(), session = randomUUID(), now = 1000;
  const first = joinWorld(db, 'guest', now, 'Visitor', session, '');
  assert.ok(first.id);
  const unexpected = () => assert.fail('rejoining a historical seat attempted to record a cost');
  const again = joinWorld(db, 'guest', now + 1000, 'Visitor', session, '', unexpected);
  assert.equal(again.id, first.id);
  assert.equal(Array.from(db.hostCostEvent.iter()).length, 0);
});
