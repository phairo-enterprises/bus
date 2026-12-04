// Game entry for a caller that owns slot storage and supplies its starting profile.
import { createIntegratedCampaignSession } from './experiments/object-local-motion/campaign-session.mjs';
import { createExperimentalLongRouteSession } from './experiments/object-local-motion/long-route-session.mjs';
import { exampleLongRouteInputs } from './experiments/object-local-motion/example-long-route-bindings.mjs';
import { integratedCampaignInputs } from './engine-game/campaign/integrated-bindings.mjs';
import { getCampaignContent } from './engine-game/campaign/progression.mjs';
import { createReservoirCampaignSession } from './experiments/object-local-motion/reservoir-session.mjs';
import { reservoirCampaignInputs } from './engine-game/campaign/reservoir-bindings.mjs';
import { getCampaignContent as getReservoirContent } from './engine-game/campaign/reservoir-progression.mjs';
import { hashValue } from './engine-game/vendor/authority/state/hash-state.js';

import { readSampleGauge, labelGaugeActions } from './engine-game/campaign/sample-fixture/gauge.mjs';

import { createShelterCampaignSession } from './experiments/object-local-motion/shelter-session.mjs';

const SHELTER_REPLAY = 'hollow-soul-shelter-replay.v1';
const HIGHFOLD_REPLAY = 'reconstructed-integrated-campaign-replay.v1';
const RESERVOIR_REPLAY = 'reconstructed-reservoir-campaign-replay.v1';
const need = (condition, code) => { if (!condition) throw Error(code); };

function withContent(session, content) {
  return Object.freeze({
    ...session,
    getCampaignContent(interactionId = null) {
      return content(session.getAcceptedState().rules, interactionId);
    }
  });
}

export function openHollowSoulCampaign({ replay = null, matchId = replay?.matchId, ...profile } = {}) {
  const slot = matchId === undefined ? { replay } : { matchId, replay };
  if (replay?.schema === 'experimental-object-local-long-route-replay.v1') {
    return createExperimentalLongRouteSession({ ...exampleLongRouteInputs(profile), ...slot });
  }

  if (replay?.schema === HIGHFOLD_REPLAY) {
    return withContent(createIntegratedCampaignSession({ ...integratedCampaignInputs(profile), ...slot }), getCampaignContent);
  }
  need(replay === null || [RESERVOIR_REPLAY,SHELTER_REPLAY].includes(replay.schema), 'CAMPAIGN_REPLAY_VERSION');
  const create = replay?.schema === RESERVOIR_REPLAY ? createReservoirCampaignSession : createShelterCampaignSession;
  const game = withContent(create({ ...reservoirCampaignInputs(profile), ...slot }), getReservoirContent);
  const getSampleGauge = () => readSampleGauge(game.getAcceptedState().rules);
  return Object.freeze({
    ...game,
    getSampleGauge,
    getAvailableInteractions() {
      const options = labelGaugeActions(game.getAvailableInteractions(), getSampleGauge());
      return options.map(option => {
        if (option.type === 'TAKE_SHELTER_BRACE') return { ...option, label: 'Take the shelter brace from the rack' };
        if (option.type === 'PIN_SHELTER_BRACE') return { ...option, label: 'Pin the brace at the shelter return' };
        return option;
      });
    }
  });
}

/** Explicit same-profile upgrade. Validate the old authority first, then replay
 * every accepted action into the new version. No positions or story facts are
 * injected. Keep the source journal and this receipt with the upgraded slot. */
export function upgradeHollowSoulCampaign({ replay, ...profile } = {}) {
  need([HIGHFOLD_REPLAY,RESERVOIR_REPLAY].includes(replay?.schema), 'CAMPAIGN_UPGRADE_SOURCE_VERSION');
  const source = openHollowSoulCampaign({ ...profile, replay });
  const before = source.getAcceptedState();
  need(!before.rules.campaign.records.some(r => r.interactionId === 'SECURE_SHELTER_RETURN'), 'CAMPAIGN_UPGRADE_SHELTER_ALREADY_SECURED');
  need(replay.schema !== HIGHFOLD_REPLAY || !before.rules.campaign.records.some(r => r.interactionId === 'TEST_SAFE_SAMPLE'), 'CAMPAIGN_UPGRADE_SAMPLE_ALREADY_TESTED');
  const target = openHollowSoulCampaign({ ...profile, matchId: replay.matchId });
  const ruleset = target.getAcceptedState().ruleset;
  for (const entry of replay.actions) {
    target.submit({ ...entry.action, rulesetId: ruleset.id, rulesetVersion: ruleset.version });
  }
  const gameplay = state => {
    const { ruleset: version, previousStateHash, rules, ...envelope } = state;
    const { bindingHash, shelterBrace, ...retained } = rules;
    if (replay.schema === HIGHFOLD_REPLAY) delete retained.sampleFixture;
    return { ...envelope, rules: retained };
  };
  need(hashValue(gameplay(before)) === hashValue(gameplay(target.getAcceptedState())), 'CAMPAIGN_UPGRADE_STATE_MISMATCH');
  const candidate = target.exportReplay();
  need(candidate.actionSerial <= replay.actionSerial, 'CAMPAIGN_UPGRADE_SERIAL_MISMATCH');
  const { replayHash: ignored, ...body } = candidate;
  body.actionSerial = replay.actionSerial;
  const upgraded = { ...body, replayHash: hashValue(body) };
  const session = candidate.actionSerial === replay.actionSerial
    ? target
    : openHollowSoulCampaign({ ...profile, replay: upgraded });
  return Object.freeze({
    session,
    receipt: Object.freeze({
      schema: 'hollow-soul-campaign-upgrade.v1',
      sourceReplayHash: replay.replayHash,
      targetReplayHash: upgraded.replayHash,
      acceptedActions: replay.actions.length,
      actionSerial: replay.actionSerial,
      sourceVersion: replay.schema,
      targetVersion: SHELTER_REPLAY
    })
  });
}
