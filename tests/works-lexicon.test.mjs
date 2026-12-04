import test from 'node:test';
import assert from 'node:assert/strict';
import {functionalAxes, outsideWorks, rankWorks} from '../axiom-gauge/works-lexicon.js';

test('each outside-work claim has one edition, matching criterion and traceable source', () => {
  const axes = new Map(functionalAxes.map(axis => [axis.id, axis]));
  assert.equal(axes.size, functionalAxes.length);
  assert.equal(new Set(outsideWorks.map(work => work.id)).size, outsideWorks.length);
  for (const work of outsideWorks) {
    assert.ok(work.edition && work.claims.length, work.title);
    if (work.medium === 'game') {
      assert.equal(new URL(work.discovery.url).hostname, 'www.metacritic.com');
      assert.ok(work.discovery.label);
    }
    assert.equal(new Set(work.claims.map(claim => claim.axisId)).size, work.claims.length);
    for (const claim of work.claims) {
      const axis = axes.get(claim.axisId);
      assert.equal(axis?.medium, work.medium);
      assert.ok(claim.detail && claim.source.title);
      assert.equal(new URL(claim.source.url).protocol, 'https:');
      if (claim.status === 'present' && axis.unit) assert.ok(Number.isSafeInteger(claim.value));
    }
  }
});

test('same two editions reverse from different ranks to a tie when the local play mode changes', () => {
  const originals = outsideWorks.filter(work => ['gears','halo'].includes(work.id)).reverse();
  const results = axis => rankWorks(axis, originals).map(({work,claim,rank}) => [work.id, claim.value, rank]);
  assert.deepEqual(results('local-versus-seats'), [['halo',4,1],['gears',2,2]]);
  assert.deepEqual(results('co-op-campaign').sort(), [['gears',2,1],['halo',2,1]]);
  assert.deepEqual(rankWorks('co-op-campaign').filter(row => row.rank).map(row => [row.work.id,row.rank]),
    [['disney-illusion-island',1],['halo',2],['gears',2]]);
  assert.deepEqual(originals.map(work => work.id), ['gears','halo']);
});

test('timing crosses discovery groups and an explicitly turn-based encounter differs from an unassessed one', () => {
  const timed = rankWorks('timed-command').filter(row => row.rank !== null);
  assert.deepEqual(timed.map(row => [row.work.discovery.label,row.rank]).sort(),
    [['Action RPG',1],['JRPG',1],['Third Person Shooter',1]]);
  const combat = rankWorks('real-time-combat');
  const mario = combat.find(row => row.work.id === 'super-mario-rpg');
  assert.equal(mario.rank, null);
  assert.equal(mario.claim.status, 'absent');
  assert.equal(combat.find(row => row.work.id === 'mario-kart-8').claim, null);
  assert.ok(combat.every(row => row.work.medium === 'game'));
  assert.ok(rankWorks('journeying-party').every(row => row.work.medium === 'anime' && row.rank === 1));
});

test('physics comparison ranks the sourced point counts without inferring a contact model from a racing label', () => {
  const rows = rankWorks('tire-contact-samples');
  assert.deepEqual(rows.filter(row => row.rank).map(row => [row.work.id,row.claim.value,row.rank]),
    [['forza-motorsport',8,1],['forza-motorsport-7',1,2]]);
  assert.equal(rows.find(row => row.work.id === 'mario-kart-8').rank, null);
  assert.equal(rankWorks('collision-boost').find(row => row.rank === 1).work.id, 'mario-kart-8');
  assert.deepEqual(rankWorks('RPG'), []);
});
