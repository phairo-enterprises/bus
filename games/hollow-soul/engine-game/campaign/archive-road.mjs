import {stationStep} from './test-floor/route.mjs';
import {INLET_FIXTURES} from './public-inlet/preparation-fixtures.mjs';
import {sampleStep} from './sample-fixture/route.mjs';
import {hasEarlierSampleObservation} from './sample-fixture/integration.mjs';
import {footItinerary} from './foot-itinerary.mjs';
import {createPlacedCampaignExtension} from './data/extension-binding.mjs';
import {FINAL_RELEASE_ARCHIVE_ANCHOR,FINAL_RELEASE_ROUTE_ANCHORS} from '../../experiments/object-local-motion/final-release-route-data.mjs';

const data=createPlacedCampaignExtension();
const notice={id:'READ_ARCHIVE_NOTICE',label:'Read notice N1',objectId:FINAL_RELEASE_ARCHIVE_ANCHOR.objectId,
  anchor:FINAL_RELEASE_ARCHIVE_ANCHOR.avatar,destination:'the Flood Archive reading landing'};
const stops=new Map([
  ['READ_ARCHIVE_CANCELLATION','the assignment cabinet'],
  ['SECURE_ARCHIVE_RETURN','the blocked return'],
  ['RELEASE_ARCHIVE_DISCHARGE','the downstream discharge'],
  ['SPEAK_NELL','Nell at Highfold'],
  ['INSPECT_PUBLIC_INLET','the public inlet at the Old Reservoir'],
  ['TEST_SAFE_SAMPLE','the sample control'],
  ['ISOLATE_PUBLIC_FEED','the public-feed gallery'],
  ['ISOLATE_TEST_FLOOR','the test-floor sled control'],
  ['SECURE_SHELTER_RETURN','the shelter return control'],
  ['VERIFY_PRESERVE_CIRCUIT','the optional Preserve inspection at Last Spill'],
  ['COMMIT_PRESERVE','the final Preserve choice at the regulator'],
  ['COMPLETE_PROVISIONAL_ROUTE','Highfold'],
  ['SPEAK_CORVIN','Corvin at Quiet Station']
].map(([id,destination])=>{
  const {label,objectId,anchor}=data.interactions.find(item=>item.id===id);
  const [u,v]=data.offsets[objectId];
  return [id,{id,label,objectId,destination,anchor:{u:anchor.u-u,v:anchor.v-v}}];
}));

// A suggested reading order only. A player who opened the discharge
// independently can continue to Highfold without doubling back for a note.
export function archiveRoad(r,game){
  const actor=r.bodies.avatar.id;
  if(r.finalRelease.record?.actorID!==actor || r.laneTrial.activeAttemptId) return null;
  const own=id=>r.campaign.records.some(row=>row.actorID===actor && row.interactionId===id);
  const open=r.campaign.tokens.includes('RESERVOIR_APPROACH_OPEN');
  // The foot itinerary has no riding step. Read the sign at the shelter
  // without issuing a crossing, dismount or journal event.
  // Both branches out of the staging area continue on foot.
  if(r.mode==='riding' && r.travel.avatar.objectId==='campaign:crane' &&
     r.travel.bike.objectId==='campaign:crane' && r.pocket.phase!=='inside' && r.playerResources.hp>0){
    const [du,dv]=data.offsets['campaign:crane'];
    const target={u:-du,v:-dv};
    const p=game.getAcceptedBodies().avatar.position;
    if(p.u===target.u && p.v===target.v){
      const ready=r.campaign.tokens.includes('RESERVOIR_READY');
      const destination=ready?'Quiet Station':'Old Reservoir';
      const text=ready
        ? 'Crane Shelf · Park here. Quiet Station lies east on foot. The north stair leads back to the reservoir.'
        : 'Crane Shelf · Park here. Take the north stair to the Old Reservoir. The east passage to Quiet Station is closed.';
      return {destination,target,text};
    }
  }
  const cairn=FINAL_RELEASE_ROUTE_ANCHORS.cairn;
  if(r.mode==='riding' && r.travel.avatar.objectId===cairn.objectId &&
     r.travel.bike.objectId===cairn.objectId && r.pocket.phase!=='inside' && r.playerResources.hp>0){
    const p=game.getAcceptedBodies().avatar.position;
    if(p.u===cairn.avatar.u && p.v===cairn.avatar.v){
      const destination=open?'Highfold':'Flood Archive';
      const text=open
        ? 'Threeway Cairn · Upper Towpath open north to Highfold. West to the Flood Archive on foot.'
        : 'Threeway Cairn · Upper Towpath closed. Park here and take the west footpath to the Flood Archive.';
      return {destination,target:{...cairn.avatar},text};
    }
  }
  let next;
  const has=t=>r.campaign.tokens.includes(t);
  if(has('FINAL_PRESERVE_COMMITTED')){
    if(!own('COMMIT_PRESERVE') || own('COMPLETE_PROVISIONAL_ROUTE')) return null;
    next={...stops.get('COMPLETE_PROVISIONAL_ROUTE'),label:'Finish the return to Highfold'};
  }else if(has('PUBLIC_FEED_ISOLATED') && has('TEST_FLOOR_ISOLATED') &&
           has('SHELTER_FEED_ISOLATED') && r.testSled?.verified){
    // Leave active Transfer and Sever work to their own guides.
    if(r.transferPreparation?.phase!=='regulator' || r.transferPreparation.records.length ||
       r.maintenanceBars?.records.length) return null;
    next=has('PRESERVE_VERIFIED')
      ? {...stops.get('COMMIT_PRESERVE'),label:'Choose Preserve to release the existing circuit. This final choice keeps the line running without relieving the worker'}
      : {...stops.get('VERIFY_PRESERVE_CIRCUIT'),label:'Inspect the existing circuit for Preserve. The final choice stays open'};
  }else if(own('SPEAK_CORVIN')){
    if(!r.publicInlet || !has('RESERVOIR_READY')) return null;
    if(r.shelterBrace?.phase==='carried' || r.publicInlet.outlet){
      next=stationStep(r,stops);
    }else if(!has('PUBLIC_FEED_ISOLATED')){
      next=stops.get(own('INSPECT_PUBLIC_INLET')?'ISOLATE_PUBLIC_FEED':'INSPECT_PUBLIC_INLET');
    }else{
      const {junction}=r.publicInlet;
      if(junction && junction.actorID!==actor) return null;
      const {objectId,u,v}=junction?INLET_FIXTURES.outlet:INLET_FIXTURES.junction;
      next={objectId,anchor:{u,v},destination:junction?'the public outlet':'the inlet junction at the Old Reservoir',
        command:junction?'OBSERVE_PUBLIC_OUTLET':'TRACE_INLET_JUNCTION',
        label:junction?'Check whether water still flows at the outlet':'Trace the gravity line from the junction'};
    }
  }else if(!open){
    if(r.finalRelease.notice?.actorID!==actor) next=notice;
    else if(!own('READ_ARCHIVE_CANCELLATION')) next=stops.get('READ_ARCHIVE_CANCELLATION');
    else next=stops.get(r.campaign.tokens.includes('ARCHIVE_RETURN_SECURED')?
      'RELEASE_ARCHIVE_DISCHARGE':'SECURE_ARCHIVE_RETURN');
  }else if(!own('SPEAK_NELL')) next=stops.get('SPEAK_NELL');
  else if(r.campaign.tokens.includes('RESERVOIR_READY')) next=stops.get('SPEAK_CORVIN');
  else if(!own('INSPECT_PUBLIC_INLET')) next=stops.get('INSPECT_PUBLIC_INLET');
  else if(hasEarlierSampleObservation(r)) next=stops.get('TEST_SAFE_SAMPLE');
  else next=sampleStep(r);
  if(!next) return null;
  const path=footItinerary(r,next);
  if(!path.available) return null;
  const step=path.steps[0],destination=next.destination;
  const target={...(step?.ownPlaneCue??next.anchor)};
  const p=game.getAcceptedBodies().avatar.position;
  const axis=p.u!==target.u?'u':'v';
  if(p[axis]!==target[axis]){
    const positive=p[axis]<target[axis];
    const heading=axis==='u'?(positive?'east':'west'):(positive?'north':'south');
    return {destination,target,heading,text:'Walk '+heading+' toward '+destination+'.'};
  }
  if(step){
    const contact=step.contactId;
    return game.getAvailableContacts().some(c=>c.contactId===contact)
      ? {destination,target,contact,text:'Continue toward '+destination+'.'}:null;
  }
  if(next.waitUpdates) return {destination,target,waitUpdates:next.waitUpdates,
    text:next.label+'. '+next.waitUpdates+' updates remaining.'};
  if(next.blocked) return {destination,target,blocked:true,text:next.label+'.'};
  const command=next===notice?notice.id:next.command??'CAMPAIGN_INTERACT';
  const offered=game.getAvailableInteractions().some(o=>o.type===command &&
    (command!=='CAMPAIGN_INTERACT' || o.payload?.interactionId===next.id));
  if(!offered) return null;
  return {destination,target,command,...(command==='CAMPAIGN_INTERACT'?{interactionId:next.id}:{}),text:next.label+'.'};
}
