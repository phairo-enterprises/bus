/** Optional investigation UI from an earned cabinet receipt. No new quest/credit. */
import {createPlacedCampaignExtension} from './data/extension-binding.mjs';
import {footItinerary} from './foot-itinerary.mjs';
const data=createPlacedCampaignExtension();
export function archiveInvestigationLeads(r){
 const who=r.bodies.avatar.id,c=r.campaign,receipt=c.dialogueReceipts.find(x=>x.actorID===who&&x.interactionId==='READ_ARCHIVE_CANCELLATION'&&c.records.some(y=>y.actorID===who&&y.interactionId===x.interactionId&&y.sequence===x.sequence));
 if(!receipt)return [];
 return ['SPEAK_NELL','SPEAK_CORVIN'].map(id=>{const i=data.interactions.find(x=>x.id===id),offset=data.offsets[i.objectId],own=c.dialogueReceipts.find(x=>x.actorID===who&&x.interactionId===id&&x.sequence>receipt.sequence&&c.records.some(y=>y.actorID===who&&y.interactionId===id&&y.sequence<=x.sequence)),known=new Set([...c.tokens,...c.facts.filter(x=>x.actorID===who).map(x=>x.fact)]),target={id,label:i.label,objectId:i.objectId,anchor:{u:i.anchor.u-offset[0],v:i.anchor.v-offset[1]}};
 return {...target,status:own?'followed-up':'optional-lead',source:i.source,earnedFrom:receipt.sequence,mandatory:false,grantsStoryCredit:false,missing:i.requires.filter(t=>!known.has(t)),itinerary:footItinerary(r,target),scope:'Candidate optional follow-up from the two records; not proof of rescue or a mandatory story gate.'};});
}
