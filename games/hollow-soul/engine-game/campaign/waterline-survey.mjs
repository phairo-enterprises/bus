import {bitsToVector} from '../../experiments/object-local-motion/fp32-wire.mjs';
import {isCombatActive} from '../../experiments/object-local-motion/combat-state.mjs';

// Quiet Station Player v23, regional-story-content.mjs, CANDIDATE-WATERLINE-SURVEY.
const steps = [
  {id:'INSPECT_WATERLINE_COUPLING',u:200,label:'Inspect the Waterline coupling',
    lines:[['OBSERVATION','At the coupling, you feel a steady vibration. This is a local observation, not a diagnosis.']]},
  {id:'CHECK_WATERLINE_SUPPORT',u:196,label:'Check the Waterline support',
    lines:[['OBSERVATION','At the support, you feel vibration too. The comparison does not establish its cause.']]},
  {id:'REPORT_WATERLINE_COMPARISON',u:200,label:'Report the comparison to Tovan',
    lines:[['HERO','I felt it at the support too. I have not found the cause.'],['TOVAN','Then those are two places to check when we can work on this line.']]}
];
export const surveyActions = Object.freeze(steps.map(step=>step.id));
const need = (ok,code) => { if (!ok) throw Error(code); };

export function surveyOptions(r) {
  const step=steps[r.waterlineSurvey.length];
  if (!step || r.mode!=='on-foot' || r.pocket.phase==='inside' || r.playerResources.hp<=0 ||
      isCombatActive(r.combat) || r.travel.avatar.objectId!=='node:J0') return [];
  const pos=bitsToVector(r.bodies.avatar.positionBits);
  const known=r.regionalStory.facts.find(f=>f.actorID===r.bodies.avatar.id);
  if (pos.u!==step.u || pos.v!==30 || !known?.known.some(f=>f.factID==='met-tovan')) return [];
  return [{type:step.id,payload:{},label:step.label}];
}

export function surveyRecord(r,action) {
  need(action.characterId===r.bodies.avatar.id && surveyOptions(r)[0]?.type===action.type,'SURVEY_UNAVAILABLE');
  return {type:action.type,actorID:action.characterId,actionID:action.actionId,sequence:action.logicalTime,
    objectId:r.travel.avatar.objectId,positionBits:{...r.bodies.avatar.positionBits}};
}

export function assertSurvey(r,state) {
  const records=r.waterlineSurvey;
  need(Array.isArray(records) && records.length<=steps.length,'SURVEY_LENGTH');
  const ids=new Set();
  let prior=0;
  for (const [i,rec] of records.entries()) {
    const p=bitsToVector(rec.positionBits);
    need(rec.type===steps[i].id && rec.actorID===r.bodies.avatar.id && rec.objectId==='node:J0' &&
      p.u===steps[i].u && p.v===30,'SURVEY_LOCATION');
    need(typeof rec.actionID==='string' && rec.actionID && !ids.has(rec.actionID) &&
      Number.isSafeInteger(rec.sequence) && rec.sequence>prior && rec.sequence<=state.logicalTime,'SURVEY_CAUSE');
    if (!i) need(r.regionalStory.records.some(s=>s.actorID===rec.actorID && s.interactionId==='ASK_TOVAN' &&
      s.sequence<rec.sequence),'SURVEY_REQUIRES_TOVAN');
    if(rec.sequence===state.logicalTime) need(rec.actionID===state.lastActionId,'SURVEY_LAST_CAUSE');
    ids.add(rec.actionID); prior=rec.sequence;
  }
}

export function surveyContent(r,id) {
  const rec=r.waterlineSurvey.findLast(s=>!id || s.type===id);
  if (!rec) return null;
  const step=steps.find(s=>s.id===rec.type);
  const lines=step.lines.map(([speaker,text])=>({speaker,text}));
  if (!id && step.id===steps[0].id) lines.push({speaker:'SURVEY',text:'Walk west along the pipe to check the support.'});
  if (!id && step.id===steps[1].id) lines.push({speaker:'SURVEY',text:'Return east to Tovan at the coupling and compare the two observations.'});
  return {sceneId:'CANDIDATE-WATERLINE-SURVEY',variant:step.id,label:step.label,
    actorID:rec.actorID,sequence:rec.sequence,lines};
}

export function surveyLabel(type) {
  return steps.find(step=>step.id===type)?.label;
}
