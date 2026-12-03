/** Engineering fixture, NOT original SMB map/physics or an approved MAX contract.
 * The scale and rates below are explicit replaceable test data. */
import {MOVEMENT_PRESSURE_TEST_POLICY} from './platformer-limit-break.mjs';
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
export const CANDIDATE_PLATFORMER_PROFILE=freeze({
 schema:'platformer-candidate-profile.v1',motionProfile:'generic-motion.v1',gearPolicyId:'none',mapId:'generic-test-map.v1',starMultiplier:'4',id:'generic-two-player-fixture.v1',
 limitBreakPolicy:MOVEMENT_PRESSURE_TEST_POLICY,
 provenance:'original engineering test course; no original SMB assets or numeric physics',
 unitsPerPixel:'256',worldMinX:'0',worldMaxX:'196608',fallY:'73728',
 bodyWidth:'3072',bodyHeight:'3840',acceleration:'40',friction:'48',
 walkSpeed:'512',runSpeed:'896',starSpeed:'4096',jumpVelocity:'-1536',
 gravityHeld:'56',gravityReleased:'112',maxFallSpeed:'2560',starTicks:'180',
 spawns:[{x:'8192',y:'57600'},{x:'16384',y:'57600'}],
 solids:[
  {id:'ground-a',x:'0',y:'61440',w:'40960',h:'8192'},
  {id:'ground-b',x:'49152',y:'61440',w:'81920',h:'8192'},
  {id:'ground-c',x:'139264',y:'61440',w:'57344',h:'8192'},
  {id:'step-a',x:'65536',y:'53248',w:'8192',h:'8192'},
  {id:'step-b',x:'98304',y:'49152',w:'8192',h:'12288'},
  {id:'overhead',x:'28672',y:'45056',w:'12288',h:'4096'},
  {id:'landing',x:'143360',y:'49152',w:'12288',h:'4096'}
 ],
 star:{x:'28672',y:'56320',w:'3072',h:'3072'},
 // Separate, explicitly provisional overload policy; not speed/invulnerability.
 interactionPolicy:{id:'candidate-distance-budget.v1',unitsPerInteraction:'512',
  discreteAbove:'2',turnBasedAbove:'6',discreteStride:'4'}
});
