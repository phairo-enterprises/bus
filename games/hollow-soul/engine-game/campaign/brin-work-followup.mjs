/** Original Brin follow-up candidate. Presentation only; v1 regional authority,
 * dialogue variants and imperial clue records are not rewritten. */
export function presentBrinWorkFollowup(r,content){
 if(!content||content.interactionId!=='ASK_BRIN'||content.actorID!==r.bodies.avatar.id)return content;
 const heard=r.regionalStory.records.find(x=>x.actorID===content.actorID&&x.interactionId==='ASK_BRIN'&&x.actionID===content.actionID&&x.sequence===content.sequence&&x.objectId==='starter:K0');
 const i=r.imperialStory,c=i?.clue;
 if(!heard||i?.actorID!==content.actorID||c?.actorID!==content.actorID||c.sequence>=heard.sequence||!i.records.some(x=>x.type==='INSPECT_IMPERIAL_CLUE'&&x.actorID===c.actorID&&x.actionID===c.actionID&&x.sequence===c.sequence&&x.workApproach===i.workApproach))return content;
 const lines=i.workApproach==='dispatch'?[
  ['HERO','The frame was removed from the order. The fitting is listed on its packing receipt.'],
  ['BRIN','Did the receipt tell you where the fitting is now?'],
  ['HERO','No. Those are separate questions.'],
  ['BRIN','A packing receipt cannot answer for the whole return floor.']
 ]:i.workApproach==='recovery'?[
  ['HERO','The fitting passed at the old setting. There is no current-setting result on the report.'],
  ['BRIN','So that report does not say it failed the new test.'],
  ['HERO','It says the result is not recorded.'],
  ['BRIN','Keep that report separate from anything else you find at the return floor.']
 ]:null;
 return lines?{...content,lines:lines.map(([speaker,text])=>({speaker,text})),presentationSource:'Original Brin work-floor follow-up; own prior clue, no inferred test or loss'}:content;
}
