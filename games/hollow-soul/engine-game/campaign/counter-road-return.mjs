import {presentBrinWorkFollowup} from './brin-work-followup.mjs';
import {regionalStoryLines} from '../../experiments/object-local-motion/regional-story-content.mjs';

function heardReferral(r, record) {
  const page = {...record, lines:regionalStoryLines('ASK_BRIN',record.variant)};
  const heard = presentBrinWorkFollowup(r,page);
  return heard.lines.some(line => line.speaker==='BRIN' && line.text.includes('Measure Gate'));
}

/** Original FL01 return greeting. Requires this actor's earlier introduction
 * and Brin encounter; no absent companion, unseen trip or new task inferred. */
export function presentCounterRoadReturn(r,content){
 if(!content||content.interactionId!=='ASK_COUNTER'||content.actorID!==r.bodies.avatar.id)return content;
 const records=r.regionalStory.records,own=records.filter(x=>x.actorID===content.actorID);
 const now=own.find(x=>x.actionID===content.actionID&&x.sequence===content.sequence&&x.interactionId==='ASK_COUNTER'&&x.objectId==='starter:A0');
 if(!now)return content;
 const intro=own.find(x=>x.interactionId==='ASK_COUNTER'&&x.objectId==='starter:A0'&&x.sequence<now.sequence);
 if (!intro) return content;
 const referral = own.some(record => record.interactionId==='ASK_BRIN' &&
   record.objectId==='starter:K0' && record.sequence>intro.sequence &&
   record.sequence<now.sequence && heardReferral(r,record));
 if (!referral) return content;
 return {...content,lines:[
  {speaker:'COUNTER WORKER',text:'Did you find Brin?'},
  {speaker:'HERO',text:'At Kilnreach. He pointed me toward Measure Gate.'},
  {speaker:'COUNTER WORKER',text:'Then the road took you further than this counter.'},
  {speaker:'HERO',text:'And brought me back past it.'},
  {speaker:'COUNTER WORKER',text:'The dry stair is still the way down, if you need it before you leave.'}
 ],presentationSource:'Original FL01/FL10 return greeting; own introduction and witnessed Kilnreach referral'};
}
