import {footItinerary} from './foot-itinerary.mjs';
import {createPlacedCampaignExtension} from './data/extension-binding.mjs';
import {FINAL_RELEASE_ARCHIVE_ANCHOR} from '../../experiments/object-local-motion/final-release-route-data.mjs';

const data=createPlacedCampaignExtension();
const notice={id:'READ_ARCHIVE_NOTICE',label:'Read notice N1',objectId:FINAL_RELEASE_ARCHIVE_ANCHOR.objectId,
  anchor:FINAL_RELEASE_ARCHIVE_ANCHOR.avatar,destination:'the Flood Archive reading landing'};
const stops=[
  ['READ_ARCHIVE_CANCELLATION','the assignment cabinet'],
  ['SECURE_ARCHIVE_RETURN','the blocked return'],
  ['RELEASE_ARCHIVE_DISCHARGE','the downstream discharge'],
  ['SPEAK_NELL','Nell at Highfold']
].map(([id,destination])=>{
  const {label,objectId,anchor}=data.interactions.find(item=>item.id===id);
  const [u,v]=data.offsets[objectId];
  return {id,label,objectId,destination,anchor:{u:anchor.u-u,v:anchor.v-v}};
});

// A suggested reading order only. A player who opened the discharge
// independently can continue to Highfold without doubling back for a note.
export function archiveRoad(r,game){
  const actor=r.bodies.avatar.id;
  if(r.finalRelease.record?.actorID!==actor || r.laneTrial.activeAttemptId) return null;
  const own=id=>r.campaign.records.some(row=>row.actorID===actor && row.interactionId===id);
  const open=r.campaign.tokens.includes('RESERVOIR_APPROACH_OPEN');
  if(own('SPEAK_NELL') || own('SPEAK_CORVIN')) return null;
  const next=open?stops[3]:r.finalRelease.notice?.actorID!==actor?notice:
    stops.find(stop=>!own(stop.id));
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
  const command=next===notice?notice.id:'CAMPAIGN_INTERACT';
  const offered=game.getAvailableInteractions().some(o=>o.type===command &&
    (next===notice || o.payload?.interactionId===next.id));
  if(!offered) return null;
  return {destination,target,command,...(next===notice?{}:{interactionId:next.id}),text:next.label+'.'};
}
