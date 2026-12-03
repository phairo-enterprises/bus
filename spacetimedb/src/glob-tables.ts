import {table,t} from 'spacetimedb/server';

export const globPlayer=table({name:'glob_player'},{
  owner:t.string().primaryKey(),balance:t.u64(),sets:t.u64(),mined:t.u64(),latest:t.string(),abilities:t.u8()
});
// Each bit certifies a particular extra-jump pickup, independent of visit order.
export const globJumpUnlock=table({name:'glob_jump_unlock'},{
  owner:t.string().primaryKey(),pickups:t.u8()
});
export const globRun=table({name:'glob_run'},{
  owner:t.string().primaryKey(),nonce:t.string(),level:t.string(),began:t.u64(),state:t.string()
});
export const globCompletion=table({name:'glob_completion'},{
  id:t.string().primaryKey(),owner:t.string(),nonce:t.string(),level:t.string(),at:t.u64(),
  count:t.u32(),steps:t.u64(),initialSkills:t.u8(),skillsCorroborated:t.bool(),
  humanEvidence:t.string(),fundingRef:t.string(),minedUnits:t.u64(),pendingOwner:t.string().index()
});
// Immutable replay facts, written at the final contact. Earlier completions only stored input steps.
export const globTrialEvidence=table({name:'glob_trial_evidence'},{
  completionId:t.string().primaryKey(),objective:t.string(),rulesVersion:t.u16(),levelId:t.string(),
  terrainRevision:t.u16(),physicsRevision:t.u16(),startTick:t.u64(),elapsedTicks:t.u64(),ticksPerSecond:t.u32(),
  initialSkills:t.u16(),initialMagnet:t.bool()
});
export const globFunding=table({name:'glob_funding'},{
  reference:t.string().primaryKey(),issuer:t.string(),currency:t.string(),cashMinor:t.u64(),
  funded:t.u64(),remaining:t.u64(),unitsPerSet:t.u64(),opened:t.u64(),available:t.bool().index()
});
export const globHumanProof=table({name:'glob_human_proof'},{
  evidence:t.string().primaryKey(),completion:t.string(),issuer:t.string()
});
export const globReserve=table({name:'glob_reserve'},{key:t.u8().primaryKey(),remaining:t.u64()});
