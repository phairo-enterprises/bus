/** Original candidate physical staging, not an ISO translation or new source event. */
export function presentTovanFirstMeeting(r,content){
 if(!content||content.interactionId!=='ASK_TOVAN'||content.variant!=='first'||content.actorID!==r.bodies.avatar.id)return content;
 const receipt=r.regionalStory.records.find(e=>e.actorID===content.actorID&&e.interactionId==='ASK_TOVAN'&&e.actionID===content.actionID&&e.sequence===content.sequence&&e.variant==='first'&&e.objectId==='node:J0');if(!receipt)return content;
 return {...content,lines:[{speaker:'OBSERVATION',text:'Tovan keeps one hand on the vibrating pipe as he gives the directions.'},...content.lines],presentationSource:'Original first-meeting staging candidate: existing pipe/hand motif, no injury, captivity or new mechanical duty asserted'};
}
