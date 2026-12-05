import {imperialWorksLead} from './imperial-works-lead.mjs';
import {IMPERIAL_CLUES} from '../../experiments/object-local-motion/imperial-story-content.mjs';
import {RETURN_WORKS_LABELS,returnWorksLines} from '../../experiments/object-local-motion/return-works-content.mjs';

export function imperialWorksPage(r,page,id) {
  const clue='INSPECT_IMPERIAL_CLUE', request='REQUEST_RETURN_WORKS';
  if(id && id!==clue && id!==request) return page;
  const clueRecord=r.imperialStory.records.find(row=>row.type===clue);
  const requestRecord=r.returnWorks.records.find(row=>row.type===request);
  const records=[clueRecord,requestRecord].filter(row=>row && row.actorID===r.bodies.avatar.id && (!id || row.type===id));
  const record=records.sort((a,b)=>b.sequence-a.sequence)[0];
  if(!record || (page && page.sequence>=record.sequence)) return page;
  const isClue=record.type===clue;
  const source=isClue?IMPERIAL_CLUES[record.workApproach]:{
    label:RETURN_WORKS_LABELS[request],lines:returnWorksLines(r,request,{knowledgeBranch:record.knowledgeBranch})
  };
  const result={...record,interactionId:record.type,label:source.label,lines:structuredClone(source.lines)};
  const lead=!id && isClue && imperialWorksLead(r);
  if(!lead) return result;
  const route={target:lead.ownPlaneWaypoint,destination:'Davi at the public Return Works alcove'};
  if(lead.direction){
    route.heading=lead.direction;
    route.text='Walk '+lead.direction+' toward Davi at the public Return Works alcove.';
  }else if(lead.contactId){
    route.contact=lead.contactId;
    route.text='Take the passage toward the public Return Works alcove.';
  }else{
    route.command=request;
    route.text='Ask Davi to inspect the return line.';
  }
  return {...result,route,lines:[...result.lines,{speaker:'ROUTE',text:route.text}]};
}
