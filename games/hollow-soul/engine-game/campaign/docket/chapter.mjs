import {advanceWaterlineDocket,assertWaterlineWork,waterlineDocketOptions,waterlineDocketLines} from './native.mjs';
export {DOCKET_TYPES,initialWaterlineWork} from './native.mjs';

const labels={
  CREATE_SURVEY_DOCKET:'Write the signed survey docket',
  TAKE_SURVEY_DOCKET:'Take the survey docket',
  LEAVE_SURVEY_DOCKET:'Leave the survey docket here',
  READ_SURVEY_DOCKET:'Read the survey docket',
  ACKNOWLEDGE_WATERLINE_INSPECTION:'Give Corvin the inspection request'
};
export const docketLabel=type=>labels[type];

// The single-protagonist edition journals the three survey actions separately
// from regional dialogue. Preserve their original causes in the docket.
function regionalView(r){
  const records=r.waterlineSurvey.map(({type,...record})=>({...record,interactionId:type}));
  return {...r.regionalStory,records:[...r.regionalStory.records,...records],
    mechanisms:{...r.regionalStory.mechanisms,waterlineSurvey:records.length===3?'reported':'unfinished'}};
}
function view(r){return {...r,regionalStory:regionalView(r)};}
export function docketOptions(r,corvinAvailable){
  if (!['node:J0','campaign:station'].includes(r.travel.avatar.objectId)) return [];
  return waterlineDocketOptions(view(r),{corvinAvailable});
}
export function advanceDocket(r,action,corvinAvailable){
  return advanceWaterlineDocket(view(r),{type:action.type,payload:action.payload,actorID:action.characterId,
    actionID:action.actionId,sequence:action.logicalTime},{corvinAvailable});
}
export function validateDocket(r,state){
  const actorID=r.bodies.avatar.id;
  assertWaterlineWork({initialActorID:actorID,switches:[],actors:{[actorID]:{regionalStory:regionalView(r)}},
    world:{waterlineWork:r.waterlineWork,campaign:r.campaign,finalRelease:r.finalRelease}},
    {logicalTime:state.logicalTime,lastActionId:state.lastActionId});
}
export function docketContent(r,id){
  const work=r.waterlineWork;
  const record=work.records.findLast(entry=>!id || entry.type===id);
  if (!record) return null;
  const lines=waterlineDocketLines(record,work.creatorActorID,{
    acknowledgedBefore:work.acknowledgmentReceipt?.sequence<record.sequence
  });
  return {sceneId:work.id,variant:record.type,label:labels[record.type],actorID:record.actorID,sequence:record.sequence,lines};
}
