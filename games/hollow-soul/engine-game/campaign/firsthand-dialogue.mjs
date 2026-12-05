/** Original candidate lines grounded in durable Draft8 AF02/04/09/11A/12.
 * Own evidence only. A world fact is not a remembered personal conversation. */
// Versioned from the f562f483 campaign dialogue. The retained module stays intact.
// Sample lines come from the retained AF07 fixture and an actor's earlier observation.
import {CAMPAIGN_EXTENSION as data} from './data/firsthand-extension.mjs';
import {nativeSampleConsequence} from './sample-fixture/native-consequence.mjs';
const need=(v,c)=>{if(!v)throw Error(c);};
export function selectCampaignDialogue(r,interactionId,sequence=Number.MAX_SAFE_INTEGER,prior=[]){
 const item=data.interactions.find(i=>i.id===interactionId);need(item,'CAMPAIGN_DIALOGUE_ID');const actorID=r.bodies.avatar.id;
 const evidence=[];const own=(fact)=>{const f=r.campaign.facts.find(f=>f.actorID===actorID&&f.fact===fact&&r.campaign.records.some(c=>c.actorID===actorID&&c.actionID===f.actionID&&c.sequence<sequence));if(f)evidence.push({fact,actionID:f.actionID});return !!f;};
 const metTovan=r.regionalStory.records.find(c=>c.actorID===actorID&&c.interactionId==='ASK_TOVAN'&&c.sequence<sequence);if(metTovan)evidence.push({fact:'MET_TOVAN',actionID:metTovan.actionID});
 const notice=r.finalRelease.notice,ownPriorNotice=notice?.actorID===actorID&&notice.sequence<sequence;if(ownPriorNotice)evidence.push({fact:'READ_ARCHIVE_NOTICE',actionID:notice.actionID});
 const canceled=own('READ_CANCELLATION'),nell=own('MET_NELL');let variant='local-observation',lines=[];
 if(interactionId==='READ_ARCHIVE_CANCELLATION'){variant=metTovan?'met-tovan':nell?'met-nell':'unknown-contact';lines=[{speaker:'RECORD',text:'Replacement crew assignment canceled. Receipt acknowledged: Corvin. Prior case remains closed.'},{speaker:'HERO',text:metTovan?'He was waiting at the shelter when I left.':nell?'I need to ask whether she saw this.':'Who checked that the relief arrived?'}];}
 else if(interactionId==='SPEAK_NELL'){variant=canceled?'cancellation-known':metTovan?'last-saw-tovan':'notice-inquiry';lines=canceled?[{speaker:'HERO',text:'I found a later cancellation.'},{speaker:'NELL',text:'After the relief notice?'},{speaker:'HERO',text:'After it. The case stayed closed.'}]:metTovan?[{speaker:'HERO',text:'He was at the shelter when I left.'},{speaker:'NELL',text:'They said someone took his shift.'}]:[{speaker:'HERO',text:'What happened at the shelter?'},{speaker:'NELL',text:'I only have the notice.'}];}
 else if(interactionId==='SPEAK_CORVIN'){variant=canceled&&ownPriorNotice?'records-corroborated':'narrow-admission';lines=[{speaker:'CORVIN',text:variant==='records-corroborated'?'I signed the relief. Then the replacement was canceled. I never reopened it.':'I did not go back.'}];}
 else if(interactionId==='VERIFY_PRESERVE_CIRCUIT'){
  // Reconstruct only preparation before this scene. Later commit/return state must
  // not rewrite an old inspection, or imply a person was relieved.
  const preparation=new Set(),mechanisms=Object.fromEntries(data.mechanisms.map(m=>[m.id,m.initial]));
  for(const record of r.campaign.records.filter(c=>c.sequence<sequence).toSorted((a,b)=>a.sequence-b.sequence)){
   const operation=data.interactions.find(i=>i.id===record.interactionId);if(!operation)continue;
   for(const token of operation.grants??[])preparation.add(token);
   for(const effect of operation.effects??[])mechanisms[effect.mechanismId]=effect.state;
  }
  const ready=item.requires.every(token=>preparation.has(token))&&['public-feed','test-floor-feed','shelter-feed'].every(id=>mechanisms[id]==='isolated');
  // Keep the existing variant/evidence receipt shape: this is richer prose,
  // not a new earned fact, choice, mechanism effect or credit.
  lines=ready?[
   {speaker:'OBSERVATION',text:'The powered public branch is isolated. The test-floor return sled is stopped. The shelter return is braced.'},
   {speaker:'HERO',text:'Three returns secured. Now the existing circuit.'},
   {speaker:'OBSERVATION',text:'The damaged section is checked and secured. Preparation is complete; the verified circuit has not yet been released by this inspection.'},
   {speaker:'HERO',text:'The preparation holds. The release is still ahead.'}
  ]:[{speaker:'OBSERVATION',text:'The three return preparations are not established for this inspection.'}];
 }
 else if(interactionId==='OBSERVE_TOVAN_ON_DUTY'){
  variant='waterline-duty-continues';
  lines=[{speaker:'HERO',text:'I could not clear this line.'},{speaker:'TOVAN',text:'Then leave the path clear for the next cart.'}];
 }
 else if(interactionId==='COMMIT_PRESERVE'){variant='preserve-not-relief';lines=[{speaker:'HERO',text:'The line is holding.'},{speaker:'CORVIN',text:'Yes.'}];}
 else if(['COMPLETE_PROVISIONAL_ROUTE','REPORT_TOVAN_ON_DUTY'].includes(interactionId)){
  variant='preserve-return';
  if(interactionId==='REPORT_TOVAN_ON_DUTY'){
   need(own('SAW_TOVAN_ON_DUTY'),'REPORT_REQUIRES_OWN_SIGHTING');
   variant='firsthand-duty-report';
  }
  lines=[{speaker:'NELL',text:'Has someone taken the shift?'},{speaker:'HERO',text:'No.'},{speaker:'NELL',text:'Then that is what I need to know.'}];}
 else {const text={SECURE_ARCHIVE_RETURN:'The return is secured.',RELEASE_ARCHIVE_DISCHARGE:'The landing is clear.',INSPECT_PUBLIC_INLET:'This inlet stays open when the return stops.',TEST_SAFE_SAMPLE:'It cannot hold all of it here.',ISOLATE_PUBLIC_FEED:'The public inlet stays open.',ISOLATE_TEST_FLOOR:'The return sled has stopped.',SECURE_SHELTER_RETURN:'The relief is braced.',VERIFY_PRESERVE_CIRCUIT:'The damaged section is secure.'}[interactionId];lines=[{speaker:'HERO',text}];}
 const sample=nativeSampleConsequence(r,{interactionId,actorID,sequence});
 if(sample)lines=sample.lines;
 return {sceneId:item.source,label:item.label,variant,evidence,lines,endingCaption:interactionId==='COMPLETE_PROVISIONAL_ROUTE'?'The public system runs. Preserving service is not proof of freeing Tovan.':null,...(sample?{causeSequence:sample.causeSequence,presentationSource:sample.presentationSource}:{})};
}
