/** Full ordinary-action physical roundtrip. No seeded snapshots or free supply. */
import assert from 'node:assert/strict';
import {moveReturnWorksFixture,returnReturnWorksBike} from './return-works-authority-test-fixture.mjs';
export {reachFinalReleaseControl,completeFinalRelease} from './final-release-authority-test-fixture.mjs';
export function completeLongRouteRoundtrip(initial,{onDepletion=()=>{},onRecovery=()=>{},onArchive=()=>{}}={}){
 let s=initial;const r=()=>s.getAcceptedState().rules,p=()=>s.getAcceptedBodies().avatar.position;
 const to=(u,v)=>{const q=p();moveReturnWorksFixture(s,u-q.u,v-q.v);};
 const hand=id=>{const bodies=s.getAcceptedBodies();s.handoff(id);assert.deepEqual(s.getAcceptedBodies(),bodies,'handoff never displaces');};
 const recover=()=>{
  assert.equal(r().resource.units,0);if(r().mode==='riding')s.interact('DISMOUNT');
  const anchor=structuredClone(r().parkedAnchor),before=r().storyProgressionUnits,object=r().travel.bike.objectId;
  s=onDepletion(s,{object,anchor,before})??s;
  const log=[],walk=(u,v)=>{const q=p(),du=u-q.u,dv=v-q.v;if(du||dv){to(u,v);log.push({du,dv});}},contact=id=>{hand(id);log.push({id});};
  if(r().travel.avatar.objectId==='old-service:J0'){walk(160,176);contact('old-service:cairn');}
  if(r().travel.avatar.objectId==='old-service:N0'){walk(160,136);contact('old-service:north');}
  if(r().travel.avatar.objectId==='old-service:L0'){walk(164,132);contact('old-service:landing');}
  if(r().travel.avatar.objectId==='old-service:V0'){walk(190,132);contact('old-service:entry');}
  if(r().travel.avatar.objectId==='imperial:P0'){walk(200,184);contact('imperial:W0:to');}
  if(r().travel.avatar.objectId==='imperial:W0'){walk(200,134);contact('imperial:W0:from');}
  if(r().travel.avatar.objectId==='node:J1'){walk(200,p().v);walk(200,118);contact('G1R:to');}
  if(r().travel.avatar.objectId==='edge:G1R'){walk(200,38);contact('G1R:from');}
  assert.equal(r().travel.avatar.objectId,'node:J0');walk(200,30);s.interact('COLLECT_PACKET');
  for(const step of log.reverse())if(step.id)hand(step.id);else moveReturnWorksFixture(s,-step.du,-step.dv);
  assert.deepEqual(r().parkedAnchor,anchor);assert.deepEqual(r().bodies.bike,anchor.body);assert.deepEqual(r().travel.bike,anchor.travel);
  const command=s.interactionEnvelope('RESTORE_BIKE');s.submit(command);const restored=s.getAcceptedState();assert.equal(r().storyProgressionUnits,before+1);assert.equal(r().resource.units,160);assert.equal(r().packetLedger.at(-1).status,'consumed');assert.equal(r().activeEpisode,null);s.submit(command);assert.deepEqual(s.getAcceptedState(),restored,'same restore deduplicated atomically');
  onRecovery(s,{object,anchor,before,after:r().storyProgressionUnits});s.interact('MOUNT');
 };
 const ride=(u,v)=>{for(const [axis,target] of [['u',u],['v',v]])while(p()[axis]!==target){if(r().resource.units===0)recover();const delta=Math.sign(target-p()[axis])*Math.min(Math.abs(target-p()[axis]),r().resource.units/8);moveReturnWorksFixture(s,axis==='u'?delta:0,axis==='v'?delta:0);}};
 const rideHand=id=>{if(r().resource.units===0)recover();hand(id);};
 returnReturnWorksBike(s);const gauge={body:structuredClone(r().bodies.bike),travel:structuredClone(r().travel.bike)};s.interact('MOUNT');
 ride(200,184);rideHand('imperial:W0:to');ride(200,134);rideHand('imperial:W0:from');ride(190,132);rideHand('old-service:entry');ride(164,132);rideHand('old-service:landing');ride(160,136);rideHand('old-service:north');ride(160,176);rideHand('old-service:cairn');ride(160,180);
 if(r().resource.units===0)recover();s.interact('DISMOUNT');const cairn=structuredClone(r().parkedAnchor);to(154,180);hand('old-service:flood-from');to(134,180);hand('old-service:flood-to');to(128,180);s.interact('READ_ARCHIVE_NOTICE');const notice=structuredClone(r().finalRelease.notice);s.interact('READ_ARCHIVE_NOTICE');assert.deepEqual(r().finalRelease.notice,notice);onArchive(s);
 to(134,180);hand('old-service:flood-to');to(154,180);hand('old-service:flood-from');to(160,180);assert.deepEqual(r().parkedAnchor,cairn);assert.deepEqual(r().bodies.bike,cairn.body);s.interact('MOUNT');
 ride(160,176);rideHand('old-service:cairn');ride(160,136);rideHand('old-service:north');ride(164,132);rideHand('old-service:landing');ride(190,132);rideHand('old-service:entry');ride(200,134);rideHand('imperial:W0:from');ride(200,184);rideHand('imperial:W0:to');ride(200,190);
 assert.deepEqual(r().bodies.bike,gauge.body);assert.deepEqual(r().travel.bike,gauge.travel);assert.equal(r().mode,'riding');return s;
}
