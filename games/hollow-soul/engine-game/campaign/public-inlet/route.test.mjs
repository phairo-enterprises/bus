import {waterlineGuide} from '../waterline-guide.mjs';
import {nativeSledOptions,advanceNativeSled,assertNativeSled,SLED_ACTIONS} from '../test-floor/native-sled.mjs';
import {nativeBraceOptions,advanceNativeBrace,assertNativeBrace,BRACE_ACTIONS,hasOwnPinnedBrace} from '../shelter-brace/native-state.mjs';
import {FINAL_RELEASE_ROUTE_CAPABILITY} from '../../../experiments/object-local-motion/final-release-route-data.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {openHollowSoulCampaign} from '../../../campaign.mjs';
import {vectorToBits,decodeLocalBody} from '../../../experiments/object-local-motion/fp32-wire.mjs';
import {archiveRoad} from '../archive-road.mjs';
import {createCampaignProgression} from '../firsthand-progression.mjs';
import {createPlacedCampaignExtension} from '../data/firsthand-binding.mjs';
import {CAMPAIGN_GEOMETRY_CONTACTS as contacts,CAMPAIGN_GEOMETRY_OFFSETS as offsets} from '../data/geometry.mjs';
import {nativeInletOptions,advanceNativeInlet,assertNativeInlet,nativeInletScene} from './native-inlet.mjs';

const progression=createCampaignProgression(createPlacedCampaignExtension());
for(const startProfile of ['A','B']) test(startProfile+' goes from Corvin through the outlet, sled verification and original shelter brace to Preserve and Highfold',()=>{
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
    getAvailableContacts:()=>contacts.filter(c=>{
      if(!c.objects.includes(here())) return false;
      const {position,footprint}=decodeLocalBody(r.bodies.avatar);
      return c.objects.every((id,i)=>['u','v'].every((axis,j)=>{
        const values=c.regions[i].map(p=>p[axis]-offsets[id][j]);
        const key=axis.toUpperCase();
        return position[axis]+footprint['min'+key]>=Math.min(...values) &&
          position[axis]+footprint['max'+key]<=Math.max(...values);
      }));
    }).map(c=>({contactId:c.id})),
    getAvailableInteractions:()=>[...progression.getCampaignInteractions(r),...nativeInletOptions(r),...nativeSledOptions(r),...nativeBraceOptions(r)]
  };
  const guide=()=>archiveRoad(r,view);
  assert.match(guide().destination,/public inlet/);
  r.campaign.records.push({actorID,interactionId:'INSPECT_PUBLIC_INLET',sequence:3});
  r.campaign.facts.push({actorID,fact:'PUBLIC_INLET_TRACED'});
  const actions=[],returnContacts=[];
  const credits=()=>r.coreTasks.story.ownership.filter(c=>c.milestoneID==='UNSELECTED-final-preserve');
  for(let i=0;i<120;i++){
    const step=guide();
    if(!step)break;
    if(step.heading){
      const pos=view.getAcceptedBodies().avatar.position;
      const axis=['east','west'].includes(step.heading)?'u':'v';
      assert.equal(step.target[axis]>pos[axis],['east','north'].includes(step.heading));
      stand({...pos,[axis]:step.target[axis]});
    }else if(step.contact){
      if(r.campaign.tokens.includes('FINAL_PRESERVE_COMMITTED')) returnContacts.push(step.contact);
      const edge=contacts.find(c=>c.id===step.contact);
      assert.ok(edge.objects.includes(here()));
      r.travel.avatar.objectId=edge.objects.find(id=>id!==here());
    }else{
      const a={type:step.command,characterId:actorID,logicalTime:10+i,actionId:'public-'+i};
      actions.push(step.interactionId??step.command);
      if(step.interactionId){
        if(step.interactionId==='COMMIT_PRESERVE'){
          assert.match(step.text,/final choice/);
          assert.equal(credits().length,0);
          assert.ok(!r.campaign.tokens.includes('DRY_EXIT_OPEN'));
        }
        const command={...a,payload:{interactionId:step.interactionId}};
        progression.advanceCampaign(r,command);
        if(step.interactionId==='SECURE_SHELTER_RETURN'){
          for(const key of ['transferPreparation','maintenanceBars']){
            const busy={...r,[key]:{...r[key],records:[{actorID}]}};
            assert.equal(archiveRoad(busy,view),null);
          }
        }
        if(step.interactionId==='COMMIT_PRESERVE'){
          assert.deepEqual(credits().map(c=>c.actorID),[actorID]);
          assert.throws(()=>progression.advanceCampaign(r,{...command,logicalTime:500,actionId:'again'}),/CAMPAIGN_UNAVAILABLE/);
          const other=structuredClone(r);
          other.campaign.records.at(-1).actorID='other';
          assert.equal(archiveRoad(other,view),null);
          r.campaign=JSON.parse(JSON.stringify(r.campaign));
        }
      }
      else if(SLED_ACTIONS.includes(a.type)){
        if(a.type==='ADVANCE_SLED') assert.ok(step.text.includes((r.testSled.updates+1)+' of 10'));
        r.testSled=JSON.parse(JSON.stringify(advanceNativeSled(r,a)));
        assertNativeSled(r);
        if(r.testSled.updates===9) assert.equal(guide().command,'ADVANCE_SLED');
        if(r.testSled.phase==='settled'&&!r.testSled.verified) assert.equal(guide().command,'VERIFY_SLED');
      }else if(BRACE_ACTIONS.includes(a.type)){
        r.shelterBrace=JSON.parse(JSON.stringify(advanceNativeBrace(r,a)));
        assertNativeBrace(r.shelterBrace,actorID);
        if(r.shelterBrace.phase==='carried'){
          const savedInlet=r.publicInlet;
          r.publicInlet={...r.publicInlet,outlet:null};
          assert.equal(guide().destination,'the shelter pin');
          r.publicInlet=savedInlet;
        }
      }else {
        assert.equal(nativeInletScene(r),null);
        r.publicInlet=structuredClone(advanceNativeInlet(r,a));
        assertNativeInlet(r);
      }
    }
  }
  assert.deepEqual(actions,['ISOLATE_PUBLIC_FEED','TRACE_INLET_JUNCTION','OBSERVE_PUBLIC_OUTLET',
    'ISOLATE_TEST_FLOOR','STOP_SLED',...Array(10).fill('ADVANCE_SLED'),'VERIFY_SLED',
    'TAKE_SHELTER_BRACE','PIN_SHELTER_BRACE','SECURE_SHELTER_RETURN',
    'VERIFY_PRESERVE_CIRCUIT','COMMIT_PRESERVE','COMPLETE_PROVISIONAL_ROUTE']);
  assert.deepEqual(returnContacts,['campaign:dry-exit','campaign:return-walk','campaign:crane-return',
    'campaign:crane-arrival','campaign:overweir-crane','campaign:highfold-overweir']);
  assert.equal(here(),'campaign:highfold');
  assert.equal(credits().length,1);
  assert.ok(r.campaign.facts.some(f=>f.actorID===actorID && f.fact==='PROVISIONAL_ROUTE_COMPLETE'));
  assert.ok(!r.campaign.facts.some(f=>f.fact==='SAW_TOVAN_ON_DUTY'));
  assert.ok(hasOwnPinnedBrace(r));
  assert.equal(r.testSled.workerEgressVerified,false);
  assert.match(nativeInletScene(r).lines[0].text,/still flows/);
  assert.equal(guide(),null);
  const followup=waterlineGuide(r,view.getAcceptedBodies().avatar.position,
    view.getAvailableContacts,view.getAvailableInteractions);
  assert.equal(followup.destination,'Tovan at the Waterline rail');
  assert.equal(followup.heading,'south');
  assert.deepEqual(r.campaign.tokens,['RESERVOIR_APPROACH_OPEN','RESERVOIR_READY','PUBLIC_FEED_ISOLATED','TEST_FLOOR_ISOLATED','SHELTER_FEED_ISOLATED',
    'PRESERVE_VERIFIED','FINAL_PRESERVE_COMMITTED','DRY_EXIT_OPEN']);
});
