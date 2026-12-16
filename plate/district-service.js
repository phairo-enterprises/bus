import {atNewsroomTable,newsroomId} from './newsroom-controls.js';
import {TUTORIAL_GATE,atTutorialGate} from './tutorial-rooms.js';
import {nearbyAxiomWorld,axiomWorldPrompt} from './axiom-world.js';
import {atArrival} from './arrival-cabinets.js';
import {gameSupercuts} from './creator-district.js';

const forecast=Object.freeze({id:newsroomId,prompt:'Inspect the plate forecast'});
const tutorial=Object.freeze({id:TUTORIAL_GATE.id,prompt:'Enter engine tutorial'});

// The play bar, touch decks and Use action all sample the same physical station.
export function districtServiceAt(state,manual){
  if(!manual || state.mapId!=='backup-strats' || state.map.waitRoom)return null;
  const door=atArrival(state);
  if(door)return door;
  if(atNewsroomTable(state))return forecast;
  if(atTutorialGate(state.actor))return tutorial;
  const cut=gameSupercuts.find(p=>Math.abs(state.actor.y-p.y)<=18 && Math.hypot(state.actor.x-p.x,state.actor.z-p.z)<=38);
  if(cut)return {id:cut.id,prompt:cut.prompt};
  const id=nearbyAxiomWorld(state.actor);
  return id?{id,prompt:axiomWorldPrompt(id)}:null;
}
