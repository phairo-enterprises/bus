// Game entry for a caller that owns slot storage and supplies its starting profile.
import { createIntegratedCampaignSession } from './experiments/object-local-motion/campaign-session.mjs';
import { createExperimentalLongRouteSession } from './experiments/object-local-motion/long-route-session.mjs';
import { exampleLongRouteInputs } from './experiments/object-local-motion/example-long-route-bindings.mjs';
import { integratedCampaignInputs } from './engine-game/campaign/integrated-bindings.mjs';
import { getCampaignContent } from './engine-game/campaign/progression.mjs';

export function openHollowSoulCampaign({ replay = null, matchId = replay?.matchId, ...profile } = {}) {
  const slot = matchId === undefined ? { replay } : { matchId, replay };
  if (replay?.schema === 'experimental-object-local-long-route-replay.v1') {
    return createExperimentalLongRouteSession({ ...exampleLongRouteInputs(profile), ...slot });
  }

  const session = createIntegratedCampaignSession({ ...integratedCampaignInputs(profile), ...slot });
  return Object.freeze({
    ...session,
    getCampaignContent(interactionId = null) {
      return getCampaignContent(session.getAcceptedState().rules, interactionId);
    }
  });
}
