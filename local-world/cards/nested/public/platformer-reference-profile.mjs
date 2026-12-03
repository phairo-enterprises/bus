/** Original-behavior-derived ordinary movement on the retained generic test map.
 * Reference constants/order are from pinned researcher reconstruction, not ROM
 * execution. Star displacement x4 and simultaneous swept contact are extensions. */
import {CANDIDATE_PLATFORMER_PROFILE} from './platformer-profile.mjs';
import {SMB_WORLD1_1_GEOMETRY as MAP} from './platformer-world1-1.mjs';
import {validatePlatformerProfile} from './platformer-simulation.mjs';
export const SMB_REFERENCE_GENERIC_MAP_PROFILE=validatePlatformerProfile({
 ...CANDIDATE_PLATFORMER_PROFILE,
 id:'smb-reference-motion-generic-map.v1',motionProfile:'smb-reference-motion.v1',gearPolicyId:'smb-ordinary-rule-binding.v1',starMultiplier:'4',
 provenance:'pinned reconstruction-derived bounded ordinary SMB movement; generic engineering map; simultaneous swept contacts and star x4 are explicit extensions; no ROM oracle',
 bodyHeight:'4096',spawns:[{x:'8192',y:'57344'},{x:'16384',y:'57344'}]
});

/** Active, source-derived overworld successor; original behavior remains bounded. */
export const SMB_REFERENCE_WORLD1_1_BASELINE_PROFILE=validatePlatformerProfile({
 ...SMB_REFERENCE_GENERIC_MAP_PROFILE,
 id:'smb-reference-world1-1-local.v1',mapId:MAP.mapId,
 provenance:'World1-1 overworld collision geometry and bounded ordinary movement derived from pinned reconstruction; no ROM oracle; swept co-op, x4 star, reset and3312px clamp are local prototype extensions',
 unitsPerPixel:MAP.unitsPerPixel,worldMinX:MAP.worldMinX,worldMaxX:MAP.worldMaxX,fallY:MAP.fallY,
 spawns:MAP.spawns,solids:MAP.solids,star:MAP.extensionStar
});

/** Adjustable April-mechanism prototype, not final MAX numerical rules. */
export const SMB_REFERENCE_PLATFORMER_PROFILE=validatePlatformerProfile({...SMB_REFERENCE_WORLD1_1_BASELINE_PROFILE,id:'smb-reference-world1-1-pressure-test.v1',limitBreakPolicy:{...SMB_REFERENCE_WORLD1_1_BASELINE_PROFILE.limitBreakPolicy,enabled:true}});
