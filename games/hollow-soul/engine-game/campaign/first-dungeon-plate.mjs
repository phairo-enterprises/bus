/** Draft8 FL07 environment text. Original control anchor; no knowledge/credit event. */
import {STORY_RELEASE_FIXTURE} from '../../experiments/object-local-motion/story-release-state.mjs';
import {decodeLocalBody,bitsToVector} from '../../experiments/object-local-motion/fp32-wire.mjs';
export function firstDungeonPlate(r){const anchor=STORY_RELEASE_FIXTURE.steps[0],p=decodeLocalBody(r.bodies.avatar).position,c=bitsToVector(anchor.positionBits);if(r.mode!=='on-foot'||r.pocket.phase==='inside'||r.travel.avatar.objectId!==anchor.objectId||Math.abs(p.u-c.u)>1||Math.abs(p.v-c.v)>1)return null;return {speaker:'PLATE',text:'Release return before gate lift.',objectId:anchor.objectId,anchor:c,source:'Draft8 FL07; authored local environmental text, not ISO transcription',events:[]};}
