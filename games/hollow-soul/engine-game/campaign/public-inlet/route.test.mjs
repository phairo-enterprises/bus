import {FINAL_RELEASE_ROUTE_CAPABILITY} from '../../../experiments/object-local-motion/final-release-route-data.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {openHollowSoulCampaign} from '../../../campaign.mjs';
import {vectorToBits,decodeLocalBody} from '../../../experiments/object-local-motion/fp32-wire.mjs';
import {archiveRoad} from '../archive-road.mjs';
import {createCampaignProgression} from '../firsthand-progression.mjs';
import {createPlacedCampaignExtension} from '../data/firsthand-binding.mjs';
import {CAMPAIGN_GEOMETRY_CONTACTS as contacts} from '../data/geometry.mjs';
import {nativeInletOptions,advanceNativeInlet,assertNativeInlet,nativeInletScene} from './native-inlet.mjs';

const progression=createCampaignProgression(createPlacedCampaignExtension());
for(const startProfile of ['A','B']) test(startProfile+' goes from Corvin to isolation, junction and firsthand outlet evidence',()=>{
  const r=openHollowSoulCampaign({startProfile}).getAcceptedState().rules;
  const actorID=r.bodies.avatar.id;
  r.storyEvidence.push('E1');
  r.finalRelease.record={actorID,type:'RELEASE_SERVICE_ROAD'};
  r.finalRelease.worldEvidence.push(FINAL_RELEASE_ROUTE_CAPABILITY);
  r.campaign.tokens.push('RESERVOIR_APPROACH_OPEN','RESERVOIR_READY');
  r.campaign.records.push({actorID,interactionId:'SPEAK_CORVIN',sequence:2});
  r.travel.avatar.objectId='campaign:station';
  const stand=p=>{r.bodies.avatar.positionBits=vectorToBits(p);};
  stand({u:270,v:240});
  const here=()=>r.travel.avatar.objectId;
  const view={
    getAcceptedBodies:()=>({avatar:decodeLocalBody(r.bodies.avatar)}),
    getAvailableContacts:()=>contacts.filter(c=>c.objects.includes(here())).map(c=>({contactId:c.id})),
    getAvailableInteractions:()=>[...progression.getCampaignInteractions(r),...nativeInletOptions(r)]
  };
  const guide=()=>archiveRoad(r,view);
  assert.match(guide().destination,/public inlet/);
  r.campaign.records.push({actorID,interactionId:'INSPECT_PUBLIC_INLET',sequence:3});
  r.campaign.facts.push({actorID,fact:'PUBLIC_INLET_TRACED'});
  const actions=[];
  for(let i=0;i<36;i++){
    const step=guide();
    if(!step)break;
    if(step.heading){
      const pos=view.getAcceptedBodies().avatar.position;
      const axis=['east','west'].includes(step.heading)?'u':'v';
      assert.equal(step.target[axis]>pos[axis],['east','north'].includes(step.heading));
      stand({...pos,[axis]:step.target[axis]});
    }else if(step.contact){
      const edge=contacts.find(c=>c.id===step.contact);
      assert.ok(edge.objects.includes(here()));
      r.travel.avatar.objectId=edge.objects.find(id=>id!==here());
    }else{
      const a={type:step.command,characterId:actorID,logicalTime:10+i,actionId:'public-'+i};
      actions.push(step.interactionId??step.command);
      if(step.interactionId) progression.advanceCampaign(r,{...a,payload:{interactionId:step.interactionId}});
      else {
        assert.equal(nativeInletScene(r),null);
        r.publicInlet=structuredClone(advanceNativeInlet(r,a));
        assertNativeInlet(r);
      }
    }
  }
  assert.deepEqual(actions,['ISOLATE_PUBLIC_FEED','TRACE_INLET_JUNCTION','OBSERVE_PUBLIC_OUTLET']);
  assert.match(nativeInletScene(r).lines[0].text,/still flows/);
  assert.equal(guide(),null);
  assert.deepEqual(r.campaign.tokens,['RESERVOIR_APPROACH_OPEN','RESERVOIR_READY','PUBLIC_FEED_ISOLATED']);
});
