import {STORY_RELEASE_FIXTURE} from '../../experiments/object-local-motion/story-release-state.mjs';
import {bitsToVector} from '../../experiments/object-local-motion/fp32-wire.mjs';
import {REGIONAL_STORY_INTERACTIONS} from '../../experiments/object-local-motion/regional-story-content.mjs';

// FL06–08. Each threshold is shared by the two adjacent rooms.
const rooms=['node:J0','edge:C10','node:R1E','edge:C11','node:R1I','edge:C12','node:R1K'];
const doors=[
  ['C10:from',192,30],['C10:to',172,30],['C11:from',164,30],
  ['C11:to',140,30],['C12:from',136,34],['C12:to',136,74]
];
const controls=STORY_RELEASE_FIXTURE.steps;
const scenes=new Map(REGIONAL_STORY_INTERACTIONS.map(s=>[s.id,s]));
const leads=['ASK_TOVAN','READ_PUMP_PLATE','READ_FEED_PLATE','INSPECT_RELEASE',...controls.map(s=>s.type)];

export function pumpWalk(r,page,game){
  const here=rooms.indexOf(r.travel.avatar.objectId);
  const actor=r.bodies.avatar.id;
  if(here<0 || r.mode!=='on-foot' || r.pocket.phase==='inside' ||
     !leads.includes(page.interactionId) || page.actorID!==actor) return null;
  const records=r.regionalStory.records.filter(row=>row.actorID===actor);
  const read=id=>records.some(row=>row.interactionId===id);
  if(!read('ASK_TOVAN') && !read('READ_PUMP_PLATE') && !read('READ_FEED_PLATE')) return null;
  const step=r.storyRelease.steps.length;
  const home=step===controls.length;
  if(home && records.some(row=>row.interactionId==='ASK_TOVAN' && row.variant.startsWith('released-'))) return null;
  let id;
  if(home) id=here===6 && !read('INSPECT_RELEASE')?'INSPECT_RELEASE':'ASK_TOVAN';
  else if(!step && here===0 && !read('READ_PUMP_PLATE') && !read('READ_FEED_PLATE')) id='READ_PUMP_PLATE';
  else if(!step && here<=2 && !read('READ_FEED_PLATE')) id='READ_FEED_PLATE';
  const scene=scenes.get(id);
  const control=controls[step];
  const goal=rooms.indexOf((scene??control).objectId);
  const destination={
    ASK_TOVAN:'Tovan at the rail', READ_PUMP_PLATE:'the shelter maintenance plate',
    READ_FEED_PLATE:'the intake gallery plate', INSPECT_RELEASE:'the spent gate control'
  }[id] ??
    ['the feed control','the regulator','the gate release'][step];
  let target=scene?.anchor??bitsToVector(control.positionBits);
  let contact;
  if(here!==goal){
    const [door,u,v]=doors[here<goal?here:here-1];
    contact=door;
    target={u,v};
  }
  const p=game.getAcceptedBodies().avatar.position;
  const axis=(here===4 && target.v!==30?['u','v']:['v','u']).find(k=>p[k]!==target[k]);
  if(axis){
    const plus=p[axis]<target[axis];
    const heading=axis==='u'?(plus?'east':'west'):(plus?'north':'south');
    return {destination,target:{...target},heading,text:'Walk '+heading+' toward '+destination+'.'};
  }
  if(contact) return game.getAvailableContacts().some(c=>c.contactId===contact)
    ? {destination,target,contact,text:home?'Cross back toward Waterline.':'Continue through the pump passage.'}:null;
  if(scene) return game.getSceneInteractions().some(o=>o.payload.interactionId===id)
    ? {destination,target:{...target},command:'STORY_INTERACT',interactionId:id,text:id==='ASK_TOVAN'?'Tell Tovan the gate is open.':scene.label+'.'}:null;
  return game.getAvailableInteractions().some(o=>o.type===control.type)
    ? {destination,target,command:control.type,text:['Interrupt the feed.','Stabilize the regulator.','Release the gate.'][step]}:null;
}
