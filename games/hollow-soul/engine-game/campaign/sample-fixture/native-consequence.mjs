/** Draft8 AF07 / sampleStory counterpart; read-only original candidate dialogue.
 * Uses an observation earned before the operation, never later fixture state. */
export function nativeSampleConsequence(r,record){
 if(!r.sampleFixture||record?.interactionId!=='TEST_SAFE_SAMPLE'||record.actorID!==r.bodies.avatar.id)return null;
 const o=r.sampleFixture.observations.find(x=>x.actorID===record.actorID&&x.sequence<record.sequence);
 if(!o)return null;
 return {causeSequence:o.sequence,lines:[
  {speaker:'HERO',text:'It held.'},
  {speaker:'MARK',text:o.remainingSource>0?'Sample limit reached. Supply remains outside the cartridge.':'Sample limit reached. The finite sample supply is exhausted.'},
  {speaker:'HERO',text:'It cannot hold all of it here.'},
  {speaker:'PLATE',text:'Sample fixture only. Main receiving bed at lower spill. Keep the drain path clear. Confirm capacity and isolate all feeds before moving the live assembly.'}
 ],presentationSource:'Draft8 AF07 original candidate; own prior sample observation, not full receiver or live service proof'};
}
