/** Single-actor integration of the retained finite AF07 sample fixture.
 * The physical reducer and units are copied unchanged from Quiet Station v32.
 * This layer binds its causes to the campaign's existing accepted journal. */
import { SAMPLE_ACTIONS, initialNativeSample, assertNativeSample, advanceNativeSample } from './native-state.mjs';
import { decodeLocalBody } from '../../../experiments/object-local-motion/fp32-wire.mjs';
import { isCombatActive } from '../../../experiments/object-local-motion/combat-state.mjs';
import { createReturnRepairCauseChecker } from '../../../experiments/object-local-motion/return-repair-state.mjs';

export { SAMPLE_ACTIONS, initialNativeSample };
const need = (condition, code) => { if (!condition) throw Error(code); };

export function hasEarlierSampleObservation(r, sequence = Number.MAX_SAFE_INTEGER) {
  return r.sampleFixture.observations.some(o => o.actorID === r.bodies.avatar.id && o.sequence < sequence);
}

export function advanceReservoirSample(r, action) {
  need(r.finalRelease.record !== null && r.campaign.tokens.includes('RESERVOIR_APPROACH_OPEN'), 'SAMPLE_APPROACH_REQUIRED');
  need(typeof action.actionId === 'string' && action.actionId.length > 0 &&
    !r.sampleFixture.records.some(e => e.actionID === action.actionId) &&
    Number.isSafeInteger(action.logicalTime) &&
    action.logicalTime > (r.sampleFixture.records.at(-1)?.sequence ?? 0), 'SAMPLE_ACTION_CAUSE');
  return advanceNativeSample(r, action);
}

export function reservoirSampleOptions(r) {
  const sequence = (r.sampleFixture.records.at(-1)?.sequence ?? 0) + 1;
  let actionId = 'sample-preview:' + sequence;
  while (r.sampleFixture.records.some(e => e.actionID === actionId)) actionId += ':next';
  return SAMPLE_ACTIONS.flatMap(type => {
    try {
      advanceReservoirSample(r, { type, characterId: r.bodies.avatar.id, actionId, logicalTime: sequence });
      return [{ type, payload: {} }];
    } catch { return []; }
  });
}

export function assertReservoirSampleHandoff(r) {
  need(r.sampleFixture.cartridge !== 'carried', 'SAMPLE_NO_REMOTE_CARRY');
}

export function assertReservoirSampleState(state) {
  const r = state.rules;
  const sample = assertNativeSample(r.sampleFixture, r.bodies.avatar.id);
  const checkCause = sample.records.length ? createReturnRepairCauseChecker(r) : null;
  const navigationTypes = ['DIAGNOSTIC_RECEIVER_STROKE', 'VERIFICATION_NAVIGATION_UPDATE'];
  const other = [
    ...r.campaign.records, ...r.campaign.dialogueReceipts, ...r.serviceRoute.records,
    ...r.returnWorks.records, ...r.returnRepair.records.filter(e => !navigationTypes.includes(e.type)),
    r.finalRelease.record, r.finalRelease.notice
  ].filter(Boolean);
  const navigationCauses = [...r.returnWorks.cycle.updates, ...r.returnRepair.records.filter(e => navigationTypes.includes(e.type))];
  for (const event of sample.records) {
    need(event.sequence <= state.logicalTime, 'SAMPLE_FUTURE_CAUSE');
    checkCause(event, event.type === 'NAVIGATION_UPDATE');
    if (event.sequence === state.logicalTime) {
      const p = decodeLocalBody(r.bodies.avatar).position;
      need(event.actionID === state.lastActionId && event.room === r.travel.avatar.objectId &&
        event.x === p.u && event.y === p.v && r.mode === 'on-foot' && r.playerResources.hp > 0 &&
        r.pocket.phase !== 'inside' && !isCombatActive(r.combat), 'SAMPLE_LAST_CONTEXT');
    }
    need(!other.some(e => e.actionID === event.actionID || e.sequence === event.sequence), 'SAMPLE_CAUSE_COLLISION');
    for (const cause of navigationCauses) {
      if (cause.actionID === event.actionID || cause.sequence === event.sequence) {
        need(event.type === 'NAVIGATION_UPDATE' && cause.actionID === event.actionID &&
          cause.sequence === event.sequence, 'SAMPLE_NAVIGATION_CAUSE_REBOUND');
      }
    }
  }
  for (const record of r.campaign.records.filter(e => e.interactionId === 'TEST_SAFE_SAMPLE')) {
    need(sample.observations.some(o => o.actorID === record.actorID && o.sequence < record.sequence), 'SAMPLE_OWN_PRIOR_OBSERVATION');
  }
  return sample;
}
