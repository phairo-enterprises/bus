import test from 'node:test';import assert from 'node:assert/strict';
import {openHollowSoulCampaign,upgradeHollowSoulCampaign} from '../../../campaign.mjs';
import {createRecoverableCampaignSession} from '../../../experiments/object-local-motion/recoverable-session.mjs';
import {neutralTransferInputs} from '../transfer/preparation.mjs';
import {integratedCampaignInputs} from '../integrated-bindings.mjs';
import {decodeLocalBody,encodeLocalBody} from '../../../experiments/object-local-motion/fp32-wire.mjs';
import {CAMPAIGN_GEOMETRY_OFFSETS as offsets} from '../data/geometry.mjs';
import {SEVER_LOCAL_SPURS_V2 as specs} from './multi-room-data.mjs';
import {initialNativeBars,advanceNativeBars,assertNativeBars,nativeBarOptions,preflightNativeBars,assertNativeBarPlacement} from './native-bars.mjs';
const options={...integratedCampaignInputs(),matchId:'bar-fixture-only'},initial=openHollowSoulCampaign({matchId:options.matchId}).getAcceptedState().rules;
const fixture=()=>({...structuredClone(initial),maintenanceBars:initialNativeBars()});
function at(r,room,u,v){const o=offsets[room];r.travel.avatar.objectId=room;r.bodies.avatar=encodeLocalBody({...decodeLocalBody(r.bodies.avatar),position:{u:u-o[0],v:v-o[1]}});}
const command=(r,room,sequence=1)=>({type:'LOWER_MAINTENANCE_BAR',payload:{objectId:room},characterId:r.bodies.avatar.id,actionId:'fixture:'+sequence,logicalTime:sequence});
test('positioned fixtures: three own control closures reconstruct, no credit or readiness grant',()=>{const r=fixture(),core=structuredClone(r.coreTasks),campaign=structuredClone(r.campaign);let seq=0;for(const s of specs){at(r,s.objectId,s.control.u,s.control.v);assert.equal(nativeBarOptions(r).length,1);r.maintenanceBars=advanceNativeBars(r,command(r,s.objectId,++seq));assert.throws(()=>advanceNativeBars(r,command(r,s.objectId,seq+1)),/ALREADY_CLOSED/);}assert.equal(r.maintenanceBars.records.length,3);assert.deepEqual(assertNativeBars({...r,maintenanceBars:JSON.parse(JSON.stringify(r.maintenanceBars))}),r.maintenanceBars);assert.deepEqual(r.coreTasks,core);assert.deepEqual(r.campaign,campaign);assert.equal('workerClearance' in r.maintenanceBars,false);const bad=structuredClone(r);bad.maintenanceBars.records[0].actorID='unplayed-counterpart';assert.throws(()=>assertNativeBars(bad),/CAUSE/);});
test('positioned fixtures: strict payload, quiet actor, location, cause and represented-body checks',()=>{const r=fixture(),s=specs[0];at(r,s.objectId,0,0);assert.throws(()=>advanceNativeBars(r,command(r,s.objectId)),/CONTROL/);at(r,s.objectId,s.control.u,s.control.v);assert.throws(()=>advanceNativeBars(r,{...command(r,s.objectId),payload:{objectId:s.objectId,clear:true}}),/ACTION/);r.playerResources.hp=0;assert.throws(()=>advanceNativeBars(r,command(r,s.objectId)),/QUIET_ACTOR/);r.playerResources.hp=1;assert.throws(()=>advanceNativeBars(r,{...command(r,s.objectId),logicalTime:0}),/CAUSE/);r.travel.bike.objectId=s.objectId;assert.throws(()=>advanceNativeBars(r,command(r,s.objectId)),/BODY_OFFSET_UNAVAILABLE|REPRESENTED_BODY_OCCUPIED/);});
test('positioned fixtures: open entry, closed reentry blocked, south shelter leaves north exit free',()=>{for(const s of specs){const r=fixture();at(r,s.objectId,0,s.barV===4?5:-5);assert.doesNotThrow(()=>assertNativeBarPlacement(r,{body:r.bodies.avatar,objectId:s.objectId}));at(r,s.objectId,s.control.u,s.control.v);r.maintenanceBars=advanceNativeBars(r,command(r,s.objectId));at(r,s.objectId,0,s.barV===4?5:-5);assert.throws(()=>assertNativeBarPlacement(r,{body:r.bodies.avatar,objectId:s.objectId}),/CLOSED_SPUR/);at(r,s.objectId,0,0);assert.doesNotThrow(()=>assertNativeBarPlacement(r,{body:r.bodies.avatar,objectId:s.objectId}));}const r=fixture(),s=specs[1];at(r,s.objectId,s.control.u,s.control.v);r.maintenanceBars=advanceNativeBars(r,command(r,s.objectId));at(r,s.objectId,0,9);assert.doesNotThrow(()=>assertNativeBarPlacement(r,{body:r.bodies.avatar,objectId:s.objectId}));});
test('positioned fixture: native rotation then movement toward closed bar fails without mutation',()=>{const r=fixture(),s=specs[0];at(r,s.objectId,3,3);r.maintenanceBars=advanceNativeBars(r,command(r,s.objectId));at(r,s.objectId,0,3.5);const before=structuredClone(r);assert.throws(()=>preflightNativeBars(r,{type:'NAVIGATION_UPDATE',payload:{heading:'north',move:true,attack:false,defend:false}},options.bindings.combat),/PASSAGE_BLOCKED|CLOSED_SPUR/);assert.deepEqual(r,before);});

test('both previous starts reopen and upgrade with all maintenance bars raised',()=>{
 for(const startProfile of ['A','B']){
  const profile={startProfile};
  const old=createRecoverableCampaignSession({...neutralTransferInputs(profile),matchId:'bar-upgrade-'+startProfile});
  old.navigationUpdate({heading:'north',move:true,attack:false,defend:false});
  const replay=old.exportReplay();
  assert.deepEqual(openHollowSoulCampaign({...profile,replay}).exportReplay(),replay);
  const {session}=upgradeHollowSoulCampaign({...profile,replay});
  assert.deepEqual(session.getAcceptedState().rules.maintenanceBars,initialNativeBars());
  assert.equal(session.getMaintenanceBars().filter(p=>p.state==='raised').length,3);
  assert.deepEqual(old.exportReplay(),replay);
 }
});
