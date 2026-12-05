/** Draft8 AF02 original candidate presentation. Both records occupy the existing
 * readable cabinet. No new action, knowledge fact, custody or source receipt. */
export function enrichArchiveCabinetScene(r,content){
 if(!content||content.sceneId!=='AF02'||content.actorID!==r.bodies.avatar.id)return content;
 const receipt=r.campaign.dialogueReceipts.find(x=>x.interactionId==='READ_ARCHIVE_CANCELLATION'&&x.actorID===content.actorID&&x.sequence===content.sequence&&x.variant===content.variant);
 const record=receipt&&r.campaign.records.find(x=>x.interactionId===receipt.interactionId&&x.actorID===receipt.actorID&&x.sequence<=receipt.sequence&&x.objectId==='campaign:records');
 if(!record)return content;
 return {...content,lines:[
  {speaker:'RECORD',text:'Waterline shelter: relief completed. Notify contact Nell, Highfold. Authorized: Corvin.'},
  {speaker:'OBSERVATION',text:'A later entry remains filed behind the completed relief notice.'},
  ...content.lines
 ],presentationSource:'Draft8 AF02 paired cabinet records; original candidate text'};
}
