import {createCopyEvidenceStore} from './copy-evidence-store.js';

// Source declarations belong to the scenario author. Asset names, directory
// labels, movement components and geometry carry no scenario declaration.
export function copyScenarioRequirement(sourceScenario) {
  switch (sourceScenario?.relationship) {
    case 'identical-original':
    case 'synchronized-full-port': {
      const {sourceGameId, sourceScenarioId} = sourceScenario;
      if (typeof sourceGameId !== 'string' || !sourceGameId.trim() ||
          typeof sourceScenarioId !== 'string' || !sourceScenarioId.trim()) {
        return {kind:'incomplete'};
      }
      return {kind:'required', sourceGameId, sourceScenarioId};
    }
    case 'different-scenario': return {kind:'different'};
    default: return {kind:'unspecified'};
  }
}

export async function checkScenarioCopy(requirement, store = createCopyEvidenceStore()) {
  if (requirement.kind === 'incomplete') {
    return {allowed:false, message:'The original scenario needs a source game and scenario ID before entry.'};
  }
  if (requirement.kind === 'different') return {allowed:true};
  if (requirement.kind !== 'required') return {decision:'defer'};
  const gameId = requirement.sourceGameId;
  try {
    if (await store.has(gameId)) return {allowed:true};
    return {allowed:false, gameId, message:'Save a private copy photograph for ' + gameId + ' to enter.'};
  } catch {
    return {allowed:false, gameId, message:'Private evidence for ' + gameId + ' could not be read. Retry entry.'};
  }
}
