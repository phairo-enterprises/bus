import {REGIONAL_STORY_INTERACTIONS} from '../../experiments/object-local-motion/regional-story-content.mjs';

// FL10. The mill road starts at Waterline. K10 admits the walker alone.
const rooms=['node:J0','edge:G1R','node:J1','starter:K10','starter:K0'];
const crossings=[
  ['G1R:from',200,38],['G1R:to',200,118],
  ['starter:K10:from',204,126],['starter:K10:to',228,126]
];
const scenes=new Map(REGIONAL_STORY_INTERACTIONS.map(s=>[s.id,s]));

export function kilnreachRoad(r,page,game){
  if(!r.storyEvidence.includes('E1') || page.actorID!==r.bodies.avatar.id ||
     r.pocket.phase==='inside' || !['ASK_TOVAN','ASK_BRIN'].includes(page.interactionId)) return null;
  if(page.interactionId==='ASK_TOVAN' && !['released-first','released-return'].includes(page.variant)) return null;
  const here=rooms.indexOf(r.travel.avatar.objectId);
  const parked=rooms.indexOf(r.travel.bike.objectId);
  if(here<0 || parked<0) return null;
  const heard=id=>r.regionalStory.records.some(row=>row.actorID===page.actorID && row.interactionId===id);
  if(heard('READ_KILNREACH_BOARD')) return null;
  const scene=scenes.get(heard('ASK_BRIN')?'READ_KILNREACH_BOARD':'ASK_BRIN');
  const riding=r.mode==='riding';
  const empty=r.resource.units===0;
  const pickup=empty && r.activeEpisode?.status==='needs-packet';
  const fetch=!riding && !pickup && (empty || parked<2);
  const goal=pickup?0:fetch?parked:riding?2:4;
  const destination=pickup?'the Waterline support packet':fetch?'the parked bike':
    riding?'Mill Verge parking':scene.id==='ASK_BRIN'?'Brin in Kilnreach':'the local work notice';
  const action=(command,text)=>game.getAvailableInteractions().some(o=>o.type===command)
    ? {destination,command,text}:null;
  if(empty && riding) return action('DISMOUNT','Dismount and retrieve a support packet from Waterline.');
  const {avatar,bike}=game.getAcceptedBodies();
  // Both G1R frames rotate together. Their origins remain (200,30) and (100,-50).
  let target=pickup?{u:200,v:30}:fetch?{u:bike.position.u+100,v:bike.position.v+80}:
    riding?{u:200,v:126}:{...scene.anchor};
  let contact;
  if(here!==goal){
    const [id,u,v]=crossings[here<goal?here:here-1];
    contact=id;
    target={u,v};
  }
  const axis=(here===2 && target.u>200?['v','u']:['u','v']).find(k=>avatar.position[k]!==target[k]);
  if(axis){
    const forward=avatar.position[axis]<target[axis];
    const heading=axis==='u'?(forward?'east':'west'):(forward?'north':'south');
    return {destination,target,heading,text:(riding?'Ride ':'Walk ')+heading+' toward '+destination+'.'};
  }
  if(contact) return game.getAvailableContacts().some(o=>o.contactId===contact)
    ? {destination,target,contact,text:'Cross toward '+destination+'.'}:null;
  if(pickup) return action('COLLECT_PACKET','Collect a packet for the bike on the mill road.');
  if(empty) return action('RESTORE_BIKE','Restore the bike with the packet.');
  if(fetch) return action('MOUNT','Mount the bike for Mill Verge.');
  if(riding) return action('DISMOUNT','Park here and take the east passage into Kilnreach on foot.');
  return game.getSceneInteractions().some(o=>o.payload.interactionId===scene.id)
    ? {destination,target,command:'STORY_INTERACT',interactionId:scene.id,text:scene.label+'.'}:null;
}
