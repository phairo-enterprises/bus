/** AF09 local operational stakes, independent of optional biography or handle.
 * First-operation records and repeat-conversation receipts are separate. */
export function presentCorvinOperation(r,content){
 if(!content||content.sceneId!=='AF09'||content.actorID!==r.bodies.avatar.id)return content;
 const matching=r.campaign.dialogueReceipts.filter(x=>x.interactionId==='SPEAK_CORVIN'&&x.actorID===content.actorID&&x.sequence===content.sequence&&x.variant===(content.recordedVariant??content.variant));
 if(matching.length!==1)return content;
 const receipt=matching[0],record=r.campaign.records.find(x=>x.interactionId==='SPEAK_CORVIN'&&x.actorID===receipt.actorID&&x.sequence<=receipt.sequence&&x.objectId==='campaign:station');if(!record)return content;
 const notice=r.finalRelease.notice,cancellation=r.campaign.facts.find(f=>f.fact==='READ_CANCELLATION'&&f.actorID===receipt.actorID&&r.campaign.records.some(x=>x.interactionId==='READ_ARCHIVE_CANCELLATION'&&x.actorID===f.actorID&&x.actionID===f.actionID&&x.sequence<receipt.sequence));
 const corroborated=content.variant==='records-corroborated'&&notice?.actorID===receipt.actorID&&notice.sequence<receipt.sequence&&!!cancellation;
 const evidenceLines=corroborated?[{speaker:'HERO',text:'The relief notice says the shift was covered. The later record cancels the replacement, but leaves the case closed.'}]:[];
 return {...content,lines:[...evidenceLines,...content.lines,{speaker:'HERO',text:'Show me which line you cannot release.'},{speaker:'CORVIN',text:'If I open it without somewhere for it to go, it comes back through the shelters.'}],presentationSource:'Draft8 AF02/AF09 own records compared at local station; operational exchange remains available without corroboration; no receiver capacity, clearance, original-handle custody or remote worker claim'};
}
