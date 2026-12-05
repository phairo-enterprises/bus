import test from 'node:test';
import assert from 'node:assert/strict';
import {openHollowSoulCampaign,upgradeHollowSoulCampaign} from '../../../campaign.mjs';
import {createFirsthandCampaignSession} from '../../../experiments/object-local-motion/firsthand-session.mjs';
import {firsthandCampaignInputs} from '../firsthand-bindings.mjs';
import {vectorToBits} from '../../../experiments/object-local-motion/fp32-wire.mjs';
import {nativePublicCircuit,nativeInletOptions,nativeInletScene,advanceNativeInlet,assertNativeInlet} from './native-inlet.mjs';

test('gravity outlet, powered return and firsthand observation have distinct causes',()=>{
  const r=openHollowSoulCampaign().getAcceptedState().rules;
  const actor=r.bodies.avatar.id;
  r.travel.avatar.objectId='campaign:reservoir';
  const stand=u=>{r.bodies.avatar.positionBits=vectorToBits({u,v:280});};
  stand(216);
  assert.ok(nativePublicCircuit(r).poweredReturn);
  assert.ok(nativePublicCircuit(r).publicOutlet);
  assert.deepEqual(nativeInletOptions(r),[]);
  r.campaign.records.push({interactionId:'ISOLATE_PUBLIC_FEED',actorID:actor,actionID:'isolate',sequence:1});
  r.campaign.tokens.push('PUBLIC_FEED_ISOLATED');
  r.campaign.mechanisms['public-feed']='isolated';
  assert.equal(nativePublicCircuit(r).poweredReturn,false);
  assert.equal(nativePublicCircuit(r).publicOutlet,true);
  assert.equal(nativeInletScene(r),null);
  const act=(type,sequence)=>advanceNativeInlet(r,{type,characterId:actor,actionId:'fixture-'+sequence,logicalTime:sequence});
  r.publicInlet=act('TRACE_INLET_JUNCTION',2);
  stand(224);
  const foreign={...r.publicInlet.junction,actorID:'unplayed-counterpart'};
  assert.throws(()=>advanceNativeInlet({...r,publicInlet:{...r.publicInlet,junction:foreign}},{type:'OBSERVE_PUBLIC_OUTLET',characterId:actor,logicalTime:3,actionId:'foreign'}));
  r.publicInlet=act('OBSERVE_PUBLIC_OUTLET',3);
  assert.equal(nativeInletScene(r).causeSequence,3);
  r.publicInlet.records[1].isolationActionID='different-isolation';
  assert.throws(()=>assertNativeInlet(r),/ISOLATION_CAUSE/);
});

test('both previous firsthand starts can reopen and upgrade without gaining an observation',()=>{
  for(const startProfile of ['A','B']){
    const p={startProfile};
    const old=createFirsthandCampaignSession({...firsthandCampaignInputs(p),matchId:'inlet-'+startProfile});
    old.navigationUpdate({heading:'north',move:true,attack:false,defend:false});
    const journal=old.exportReplay();
    assert.deepEqual(openHollowSoulCampaign({...p,replay:journal}).exportReplay(),journal);
    const {session,receipt}=upgradeHollowSoulCampaign({...p,replay:journal});
    assert.equal(receipt.sourceReplayHash,journal.replayHash);
    assert.equal(receipt.targetVersion,'hollow-soul-transfer-recoverable-replay.v1');
    assert.deepEqual(session.getAcceptedState().rules.publicInlet.records,[]);
    assert.deepEqual(old.exportReplay(),journal);
  }
});
