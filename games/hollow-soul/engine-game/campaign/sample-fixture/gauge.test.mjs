import {sampleStep} from './route.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { openHollowSoulCampaign } from '../../../campaign.mjs';
import { vectorToBits } from '../../../experiments/object-local-motion/fp32-wire.mjs';
import { advanceNativeSample, assertNativeSample, nativeSampleOptions } from './native-state.mjs';
import { labelGaugeActions, readSampleGauge } from './gauge.mjs';
import { SAMPLE_FIXTURE as fixture } from './data.mjs';

test('local dial follows the native valve, partial fill, drain, refill and observation', () => {
  const game = openHollowSoulCampaign();
  assert.equal(game.getSampleGauge(), null);
  const rules = game.getAcceptedState().rules;
  rules.travel.avatar.objectId = fixture.objectId;
  function standAt(point) { rules.bodies.avatar.positionBits = vectorToBits(point); }
  function use(type) {
    const sequence = rules.sampleFixture.records.length + 1;
    rules.sampleFixture = advanceNativeSample(rules, {type, characterId:rules.bodies.avatar.id,
      actionId:'gauge-' + sequence, logicalTime:sequence});
  }
  function options() { return labelGaugeActions(nativeSampleOptions(rules), readSampleGauge(rules)); }
  standAt(fixture.control);
  assert.match(readSampleGauge(rules).text, /on the rack/);
  use('ISOLATE_SAMPLE_LOOP');
  standAt(fixture.rack);
  assert.equal(readSampleGauge(rules), null);
  use('PICKUP_SAMPLE_CARTRIDGE');
  standAt(fixture.control);
  use('SEAT_SAMPLE_CARTRIDGE');
  use('OPEN_SAMPLE_VALVE');
  for (let i = 0; i < 3; i++) use('NAVIGATION_UPDATE');
  const recordCount = rules.sampleFixture.records.length;
  const close = options().find(option => option.type === 'CLOSE_SAMPLE_VALVE');
  assert.match(close.label, /3\/8.*filling.*remaining 13/);
  assert.deepEqual(close.payload, {});
  assert.equal(rules.sampleFixture.records.length, recordCount);
  const restored = JSON.parse(JSON.stringify(rules));
  assertNativeSample(restored.sampleFixture, restored.bodies.avatar.id);
  assert.deepEqual(readSampleGauge(restored), readSampleGauge(rules));
  assert.equal(sampleStep(restored).waitUpdates,5);
  use('CLOSE_SAMPLE_VALVE');
  assert.equal(sampleStep(rules).command,'DRAIN_SAMPLE');
  assert.match(readSampleGauge(rules).text, /3\/8.*closed/);
  use('DRAIN_SAMPLE');
  use('NAVIGATION_UPDATE');
  assert.match(readSampleGauge(rules).text, /2\/8.*emptying/);
  assert.equal(sampleStep(rules).waitUpdates,2);
  use('NAVIGATION_UPDATE');
  use('NAVIGATION_UPDATE');
  use('OPEN_SAMPLE_VALVE');
  for (let i = 0; i < 8; i++) use('NAVIGATION_UPDATE');
  assert.match(options().find(option => option.type === 'OBSERVE_SAMPLE_MARK').label, /8\/8.*stopped.*remaining 5/);
  assert.equal(rules.sampleFixture.observations.length, 0);
  assert.equal(sampleStep(rules).command,'OBSERVE_SAMPLE_MARK');
  const missed=structuredClone(rules);
  const seq=missed.sampleFixture.records.length+1;
  missed.sampleFixture=advanceNativeSample(missed,{type:'DRAIN_SAMPLE',characterId:missed.bodies.avatar.id,actionId:'missed',logicalTime:seq});
  for(let n=1;n<=8;n++) missed.sampleFixture=advanceNativeSample(missed,{type:'NAVIGATION_UPDATE',characterId:missed.bodies.avatar.id,actionId:'missed-'+n,logicalTime:seq+n});
  assert.equal(sampleStep(missed).blocked,true);
  use('OBSERVE_SAMPLE_MARK');
  assert.equal(rules.sampleFixture.observations.length, 1);
  use('DRAIN_SAMPLE');
  for (let i = 0; i < 8; i++) use('NAVIGATION_UPDATE');
  use('OPEN_SAMPLE_VALVE');
  for (let i = 0; i < 5; i++) use('NAVIGATION_UPDATE');
  assert.match(readSampleGauge(rules).text, /5\/8.*supply is empty/);
  assert.equal(sampleStep(rules),null);
  assert.ok(!options().some(option => option.type === 'OBSERVE_SAMPLE_MARK'));
  standAt(fixture.rack);
  assert.equal(readSampleGauge(rules), null);
});
