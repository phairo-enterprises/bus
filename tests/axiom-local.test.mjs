import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalAxiom} from '../plate/axiom-local.js';
import {hashReplay, replayBytes} from '../axiom-gauge/custody.mjs';

const action = (type, fields) => ({id:crypto.randomUUID(), type, ...fields});

test('device allowance covers measured bytes, supports redirection, and preserves private committed receipts', async () => {
  const api = createLocalAxiom({});
  let changes = 0;
  const unsubscribe = api.onChange(() => changes++);
  const initial = await api({type:'summary'});
  const [declined, preferred] = initial.categories;
  assert.deepEqual([initial.scope, initial.persistent, initial.unit, initial.viewer.budget, initial.viewer.historyCount],
    ['device', false, 'payload bytes', 65536, 0]);
  assert.ok(initial.categories.every(item => item.sample && !item.selected && !item.authoredByViewer));
  assert.ok(!('description' in declined));
  await assert.rejects(api({type:'inspect',targetId:declined.id}), /free view/);
  const first = action('view', {targetId:declined.id, viewCost:0, actor:'spoofed'});
  const duplicate = await Promise.all([api(first), api(first)]);
  assert.deepEqual(duplicate[0], duplicate[1]);
  await assert.rejects(api({...first, targetId:preferred.id}), /another action/);
  await api(action('view', {targetId:preferred.id}));
  const sub = await api(action('super', {targetId:preferred.id, amount:7}));
  assert.equal(sub.settlement.fee, String(preferred.viewCost));
  const allocation = action('allocate', {targetId:preferred.id, amount:declined.viewCost});
  await Promise.all([api(allocation), api(allocation)]);
  const summary = await api({type:'summary'});
  assert.equal(summary.viewer.redirectable, 0);
  assert.equal(summary.viewer.available, 65536 - 7 - preferred.viewCost - declined.viewCost);
  assert.equal(summary.viewer.historyCount, 4);
  assert.equal(changes, 0);
  const target = await api({type:'inspect', targetId:preferred.id});
  assert.deepEqual([target.entry.supporters, target.entry.donations, target.entry.redirected], [1,7,allocation.amount]);
  assert.ok(target.contributions.every(part => !('actor' in part)));
  const {records, owner, historyHead} = await api({type:'history'});
  let previous = null;
  for (const [index, record] of records.entries()) {
    assert.equal(record.previous, previous);
    assert.equal(record.sequence, index + 1);
    const frame = ['wf-axiom-device-history/v1', owner, record.sequence, previous, record.payload];
    previous = await hashReplay(new TextEncoder().encode(JSON.stringify(frame)));
    assert.equal(record.hash, previous);
  }
  assert.equal(historyHead, previous);
  records[0].payload.event.actor = 'changed';
  assert.equal((await api({type:'history'})).records[0].payload.event.actor, 'device-viewer');
  unsubscribe(); api.close();
  await assert.rejects(api({type:'summary'}), /closed/);
});

test('device views exclude the author and never mint extra funding or duplicate a contribution', async () => {
  const session = {}, api = createLocalAxiom(session);
  const item = action('category', {subject:'Games', title:'独立', description:'Local test definition.'});
  await api(item);
  const visit = action('view', {targetId:item.id});
  const noop = await api(visit);
  assert.equal(noop.unchanged, true);
  assert.deepEqual(await api(visit), noop);
  assert.equal(noop.receipt, null);
  await assert.rejects(api(action('super', {targetId:item.id, amount:2})), /other participants/);
  await assert.rejects(api(action('fund', {amount:5})), /gauge action/);
  const entry = (await api({type:'inspect', targetId:item.id})).entry;
  assert.equal(entry.viewCost, replayBytes(entry).byteLength);
  assert.deepEqual([entry.authoredByViewer, entry.sample, entry.views, entry.supporters], [true,false,0,0]);
  assert.equal((await createLocalAxiom(session)({type:'summary'})).viewer.historyCount, 1);
  assert.equal((await createLocalAxiom({})({type:'summary'})).viewer.historyCount, 0);
  const candidate = (await api({type:'summary'})).categories[0];
  const bonus = action('super', {targetId:candidate.id, amount:65536});
  await api(action('view', {targetId:candidate.id}));
  await assert.rejects(api(bonus), /donation exceeds/);
  assert.equal((await api({type:'inspect', targetId:candidate.id})).entry.supporters, 0);
  assert.equal((await api({type:'summary'})).viewer.available, 65536);
  api.close();
});

test('device catalog, contribution ledger and history use independent 24-row cursors', async () => {
  const api = createLocalAxiom({});
  const first = (await api({type:'summary'})).categories[0];
  await api(action('view', {targetId:first.id}));
  for (let i = 0; i < 25; i++) {
    await api(action('super', {targetId:first.id,amount:1}));
    await api(action('review', {categoryId:first.id, subject:'A game', title:String(i), description:'Evidence.'}));
  }
  const catalog = await api({type:'summary'}), next = await api({type:'summary',offset:catalog.nextOffset});
  assert.equal(catalog.categories.length + catalog.reviews.length, 24);
  assert.equal(next.reviews.length, 3);
  assert.equal(next.nextOffset, null);
  const details = await api({type:'inspect',targetId:first.id});
  assert.equal(details.contributions.length, 24);
  const rest = await api({type:'inspect',targetId:first.id,offset:details.nextOffset});
  assert.equal(24 + rest.contributions.length, details.entry.contributionCount);
  assert.equal(rest.nextOffset, null);
  const evidence = {type:'evidence',categoryId:first.id,subject:' A GAME '};
  const ratings = await api(evidence);
  assert.deepEqual([ratings.total,ratings.reviews.length,ratings.nextOffset], [25,24,24]);
  assert.ok(ratings.reviews.every(row => !('actor' in row) && !('description' in row) && !('title' in row)));
  const nextRatings = await api({...evidence,offset:24,limitTotal:25});
  assert.equal(nextRatings.reviews.length, 1);
  assert.equal(nextRatings.nextOffset, null);
  assert.deepEqual((await api({...evidence,offset:24,limitTotal:24})).reviews, []);
  const history = await api({type:'history',offset:48});
  assert.equal(history.records.length, 3);
  assert.equal(history.nextOffset, null);
  api.close();
});
