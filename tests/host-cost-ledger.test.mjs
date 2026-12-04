import assert from 'node:assert/strict';
import test from 'node:test';
import {decodeTextMe} from '../plate/textme-records.js';
import {monthlyHostInvoice, recordAdmissionCost} from '../spacetimedb/src/host-cost-service.mjs';

const reader = 'a'.repeat(64);
const other = 'b'.repeat(64);
const start = '2026-12-01T00:00:00.000Z';
const end = '2027-01-01T00:00:00.000Z';
const terms = {
  id: 'seat-v1', effectiveFrom: start, issuer: 'MAX', payer: 'architect',
  unit: 'globs', decimals: 2, seatSubunits: '4',
};

function table(primary, unique = []) {
  const rows = new Map();
  const result = {
    insert(row) {
      assert(!rows.has(row[primary]), 'duplicate primary key: ' + row[primary]);
      for (const key of unique) assert(!result[key].find(row[key]), 'duplicate ' + key);
      rows.set(row[primary], structuredClone(row));
      return row;
    },
  };
  result[primary] = {
    find: key => structuredClone(rows.get(key)),
    update(row) {
      assert(rows.has(row[primary]), 'updating missing row');
      rows.set(row[primary], structuredClone(row));
      return row;
    },
  };
  for (const key of unique) {
    result[key] = {find: value => structuredClone([...rows.values()].find(row => row[key] === value))};
  }
  return result;
}

function fixture() {
  const db = {hostCostEvent: table('id', ['auditKey']), hostCostMonth: table('key')};
  return (at, tariff = terms, sender = reader) => ({
    db,
    env: {HOST_COST_READER: reader, HOST_COST_TERMS: JSON.stringify(tariff)},
    sender: {toHexString: () => sender}, databaseIdentity: {toHexString: () => 'c'.repeat(64)},
    timestamp: {microsSinceUnixEpoch: BigInt(Date.parse(at)) * 1000n},
  });
}

function admission(serial) {
  return 'admission/' + serial.toString(16).padStart(16, '0');
}

function statement(tx, query = {}) {
  const {issuer, payer, unit, decimals} = terms;
  return monthlyHostInvoice(tx, JSON.stringify({month: '2026-12', issuer, payer, unit, decimals, ...query}));
}

function lookup(tx, serial) {
  return monthlyHostInvoice(tx, JSON.stringify({eventId: admission(serial)}));
}

test('a lost acknowledgement preserves the admission sponsor, tariff, bytes and invoice month through a retry', () => {
  const tx = fixture();
  const firstTerms = {...terms, seatByteSubunits: '2', peak: {startMinuteUTC: 1380, endMinuteUTC: 60, seatSubunits: '12'}};
  const before = tx('2026-12-31T23:59:59.999Z', firstTerms);
  const original = recordAdmissionCost(before, admission(1), 7);
  assert.equal(original.subunits, '26');
  assert.equal(original.band, 'peak');

  const nextTerms = {...terms, id: 'seat-v2', effectiveFrom: end, payer: 'donor', seatSubunits: '31'};
  const after = tx(end, nextTerms);
  assert.deepEqual(recordAdmissionCost(after, admission(1), 999), original);
  assert.deepEqual(lookup(after, 1).event, original);
  const december = statement(after);
  assert.equal(december.count, '1');
  assert.equal(december.totalSubunits, '26');
  const invoice = decodeTextMe(december.invoiceText);
  assert.equal(invoice.kind, 'invoice');
  assert.equal(invoice.recipient, 'architect');
  assert.equal(invoice.amount, '0.26');
  assert.equal(invoice.issuedAt, end);
  assert.equal(december.firstRecordedAt, original.at);

  const second = recordAdmissionCost(after, admission(2), 999);
  assert.equal(second.payer, 'donor');
  assert.equal(second.subunits, '31');
  const january = statement(after, {month: '2027-01', payer: 'donor'});
  assert.equal(january.count, '1');
  assert.equal(january.status, 'open');
  assert.equal(january.invoiceText, null);
  assert.equal(statement(after).invoiceText, december.invoiceText);
});

test('peak windows include their UTC starting minute and exclude their ending minute', () => {
  for (const [peak, cases] of [
    [{startMinuteUTC: 1380, endMinuteUTC: 60, seatSubunits: '12'}, [
      ['00:00:00.000', true], ['00:59:59.999', true], ['01:00:00.000', false],
      ['22:59:59.999', false], ['23:00:00.000', true], ['23:59:59.999', true],
    ]],
    [{startMinuteUTC: 480, endMinuteUTC: 510, seatSubunits: '12', seatByteSubunits: '5'}, [
      ['07:59:59.999', false], ['08:00:00.000', true], ['08:29:59.999', true], ['08:30:00.000', false],
    ]],
  ]) {
    const tx = fixture();
    for (const [serial, [clock, inPeak]] of cases.entries()) {
      const event = recordAdmissionCost(tx('2026-12-12T' + clock + 'Z', {...terms, seatByteSubunits: '2', peak}), admission(serial + 1), 3);
      const byteRate = inPeak ? peak.seatByteSubunits ?? '2' : '2';
      assert.equal(event.band, inPeak ? 'peak' : 'base', clock);
      assert.equal(event.subunits, ((inPeak ? 12n : 4n) + 3n * BigInt(byteRate)).toString(), clock);
    }
  }
});

test('admission and byte components retain integer precision from measured UTF-8 bytes through TextMe', () => {
  const tx = fixture();
  const price = {...terms, seatSubunits: '9007199254740993', seatByteSubunits: '9007199254740995'};
  const bytes = new TextEncoder().encode('é🙂').byteLength;
  assert.equal(bytes, 6);
  const event = recordAdmissionCost(tx(start, price), admission(1), bytes);
  assert.equal(event.quantity, '1');
  assert.equal(event.seatStateBytes, 6);
  assert.equal(event.seatSubunits, price.seatSubunits);
  assert.equal(event.seatByteSubunits, price.seatByteSubunits);
  assert.equal(event.storageSubunits, '54043195528445970');
  assert.equal(event.subunits, '63050394783186963');
  const report = statement(tx(end));
  assert.equal(report.totalSubunits, event.subunits);
  assert.equal(decodeTextMe(report.invoiceText).amount, '630503947831869.63');
});

test('explicit zeros produce known amounts while a missing required measurement leaves its own account unresolved', () => {
  const tx = fixture();
  const zeroRate = {...terms, seatSubunits: '0', seatByteSubunits: '0'};
  assert.equal(recordAdmissionCost(tx(start, zeroRate), admission(1)).subunits, '0');
  const metered = {...terms, seatSubunits: '0', seatByteSubunits: '7'};
  assert.equal(recordAdmissionCost(tx(start, metered), admission(2), 0).subunits, '0');
  const unknown = recordAdmissionCost(tx(start, metered), admission(3));
  assert.equal(unknown.seatStateBytes, null);
  assert.equal(unknown.subunits, null);
  assert.equal(unknown.payer, terms.payer);
  recordAdmissionCost(tx(start, metered), admission(4), 2);
  recordAdmissionCost(tx(start, {...metered, payer: 'donor'}), admission(5), 3);
  const report = statement(tx(end));
  assert.equal(report.unpricedCount, '1');
  assert.equal(report.pricedSubtotalSubunits, '14');
  assert.equal(report.totalSubunits, null);
  assert.equal(report.invoiceText, null);
  assert.equal(decodeTextMe(statement(tx(end), {payer: 'donor'}).invoiceText).amount, '0.21');
});

test('missing terms remain auditable and block issue of a partial monthly invoice', () => {
  const tx = fixture();
  const unconfigured = tx(start);
  delete unconfigured.env.HOST_COST_TERMS;
  const missing = recordAdmissionCost(unconfigured, admission(1), 17);
  assert.equal(missing.reason, 'terms_missing');
  assert.equal(missing.subunits, null);
  assert.equal(recordAdmissionCost(tx(start), admission(1), 17).subunits, null);
  recordAdmissionCost(tx(start), admission(2), 17);
  const report = statement(tx(end));
  assert.equal(report.invoiceText, null);
  assert.equal(report.unpricedCount, '1');
  assert.equal(report.unattributedCount, '1');
  assert.equal(report.totalSubunits, null);
  assert.equal(report.pricedSubtotalSubunits, '4');
  const unknown = monthlyHostInvoice(tx(end), JSON.stringify({month: '2026-12', unpriced: true}));
  assert.deepEqual(unknown.events.map(event => event.eventId), [admission(1)]);
  assert.deepEqual(lookup(tx(end), 1).event, missing);
});

test('a tariff cannot price a pre-effective allocation; history with no observed allocation remains absent', () => {
  const tx = fixture();
  const late = {...terms, effectiveFrom: '2026-12-12T12:00:00.001Z'};
  const before = tx('2026-12-12T12:00:00.000Z', late);
  const early = recordAdmissionCost(before, admission(1), 4);
  assert.equal(early.subunits, null);
  assert.equal(early.payer, null);
  assert.equal(early.reason, 'terms_not_effective');
  assert.equal(recordAdmissionCost(tx(late.effectiveFrom, late), admission(2), 4).subunits, '4');
  assert.equal(lookup(tx(end), 99).status, 404);
  assert.equal(statement(tx(end), {month: '2026-11'}).status, 404);
});

test('invalid attribution or effective date leaves the unknown event available in the monthly unattributed audit', () => {
  for (const invalid of [{decimals: 2.5}, {payer: ''}, {unit: ''}, {effectiveFrom: '2026-02-31T00:00:00.000Z'}]) {
    const tx = fixture();
    const event = recordAdmissionCost(tx(start, {...terms, ...invalid}), admission(1), 1);
    assert.equal(event.subunits, null);
    assert.equal(event.reason, 'terms_invalid');
    assert.equal(event.payer, null);
    assert.deepEqual(lookup(tx(end), 1).event, event);
    const unknown = monthlyHostInvoice(tx(end), JSON.stringify({month: '2026-12', unpriced: true}));
    assert.deepEqual(unknown.events, [event]);
  }
});

test('an effective declared payer retains its own malformed price while a different sponsor can close out the month', () => {
  for (const [badPrice, issue] of [
    [{seatSubunits: '0.1'}, 'invalid_base_rate'], [{seatByteSubunits: -1}, 'invalid_base_rate'],
    [{unexpectedMultiplier: '2'}, 'unsupported_fields'],
    [{peak: {startMinuteUTC: 60, endMinuteUTC: 60, seatSubunits: '0'}}, 'invalid_peak_terms'],
  ]) {
    const tx = fixture();
    const malformed = recordAdmissionCost(tx(start, {...terms, ...badPrice}), admission(1), 7);
    assert.equal(malformed.reason, 'terms_invalid');
    assert.equal(malformed.priceIssue, issue);
    assert.equal(malformed.subunits, null);
    assert.equal(malformed.payer, terms.payer);
    assert.equal(malformed.tariff, terms.id);
    assert.deepEqual(malformed.terms, {effectiveFrom: terms.effectiveFrom, id: terms.id, issuer: terms.issuer,
      payer: terms.payer, unit: terms.unit, decimals: terms.decimals});
    recordAdmissionCost(tx(start), admission(2), 0);
    recordAdmissionCost(tx(start, {...terms, payer: 'donor'}), admission(3), 0);
    const pending = statement(tx(end));
    assert.equal(pending.unattributedCount, '0');
    assert.equal(pending.unpricedCount, '1');
    assert.equal(pending.pricedSubtotalSubunits, '4');
    assert.equal(pending.totalSubunits, null);
    assert.equal(pending.invoiceText, null);
    assert.equal(decodeTextMe(statement(tx(end), {payer: 'donor'}).invoiceText).amount, '0.04');
  }
});

test('the invoice selector keeps payer, issuer, unit and decimal scales separate', () => {
  const tx = fixture();
  const alternatives = [{}, {payer: 'donor'}, {issuer: 'other-host'}, {unit: 'credits'}, {decimals: 3}];
  for (const [index, dims] of alternatives.entries()) {
    const scoped = {...terms, ...dims, seatSubunits: String(100 + index)};
    recordAdmissionCost(tx(start, scoped), admission(index + 1), 0);
  }
  const invoices = new Set();
  for (const [index, dims] of alternatives.entries()) {
    const report = statement(tx(end), dims);
    assert.equal(report.count, '1');
    assert.equal(report.totalSubunits, String(100 + index));
    const invoice = decodeTextMe(report.invoiceText);
    assert.equal(invoice.issuer, dims.issuer ?? terms.issuer);
    assert.equal(invoice.recipient, dims.payer ?? terms.payer);
    assert.equal(invoice.unit, dims.unit ?? terms.unit);
    assert.equal(invoice.amount, index === 4 ? '0.104' : '1.0' + index);
    invoices.add(invoice.id);
  }
  assert.equal(invoices.size, alternatives.length);
});

test('a paged audit retains every event exactly once and exports the same complete invoice on every page', () => {
  const tx = fixture();
  for (let serial = 1; serial <= 5; serial++) recordAdmissionCost(tx(start), admission(serial), serial);
  const closed = tx(end);
  const first = statement(closed, {limit: 2});
  const second = statement(closed, {after: first.nextAfter, limit: 2});
  const last = statement(closed, {after: second.nextAfter, limit: 2});
  assert.deepEqual([first, second, last].map(page => page.events.length), [2, 2, 1]);
  assert.equal(last.nextAfter, null);
  assert.deepEqual([first, second, last].flatMap(page => page.events.map(event => event.eventId)), [1, 2, 3, 4, 5].map(admission));
  for (const page of [first, second, last]) {
    assert.equal(page.count, '5');
    assert.equal(page.totalSubunits, '20');
    assert.equal(page.invoiceText, first.invoiceText);
  }
  assert.equal(decodeTextMe(first.invoiceText).amount, '0.20');
  assert.equal(statement(tx('2028-03-01T00:00:00Z')).invoiceText, first.invoiceText);
});

test('both event and monthly lookups require a reader authorized by the host', () => {
  const tx = fixture();
  recordAdmissionCost(tx(start), admission(1), 1);
  const denied = tx(end, terms, other);
  assert.equal(lookup(denied, 1).status, 403);
  assert.equal(statement(denied).status, 403);
  const unconfigured = tx(end);
  delete unconfigured.env.HOST_COST_READER;
  assert.equal(statement(unconfigured).status, 403);
  assert.equal(lookup(tx(end), 1).ok, true);
  const prefixed = tx(end);
  prefixed.env.HOST_COST_READER = '0x' + reader.toUpperCase();
  assert.equal(lookup(prefixed, 1).ok, true);
  prefixed.env.HOST_COST_READER = '0x' + other;
  assert.equal(lookup(prefixed, 1).status, 403);
});
