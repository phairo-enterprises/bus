import {atNewsroomTable,newsroomId} from './newsroom-controls.js';
import {TUTORIAL_GATE,atTutorialGate} from './tutorial-rooms.js';
import {nearbyAxiomWorld,axiomWorldPrompt} from './axiom-world.js';

const forecast=Object.freeze({id:newsroomId,prompt:'Inspect the plate forecast'});
const tutorial=Object.freeze({id:TUTORIAL_GATE.id,prompt:'Enter engine tutorial'});

// The play bar, touch decks and Use action all sample the same physical station.
export function districtServiceAt(state,manual){
  if(!manual || state.mapId!=='backup-strats' || state.map.waitRoom)return null;
  if(atNewsroomTable(state))return forecast;
  if(atTutorialGate(state.actor))return tutorial;
  const id=nearbyAxiomWorld(state.actor);
  return id?{id,prompt:axiomWorldPrompt(id)}:null;
}
