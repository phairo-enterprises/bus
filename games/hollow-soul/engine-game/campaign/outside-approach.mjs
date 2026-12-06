import {STARTER_ROUTE_BIKE_OFFSETS, STARTER_ROUTE_AVATAR_OFFSETS} from '../../experiments/object-local-motion/starter-route-data.mjs';

// FL05A/B. The two marker roads share the same distances, rotated at Tinwater.
export function outsideApproach(r, page, game) {
  const start = r.regionalStory.startProfile;
  if (page.interactionId !== 'READ_WATERLINE_MARKER_'+start ||
      page.actorID !== r.bodies.avatar.id || r.pocket.phase === 'inside' ||
      r.regionalStory.records.some(row => row.actorID === page.actorID && row.interactionId === 'ASK_TOVAN')) return null;
  const road = 'starter:'+start+'W';
  const rooms = ['starter:'+start+'2',road,'node:J0'];
  const here = rooms.indexOf(r.travel.avatar.objectId);
  const parked = rooms.indexOf(r.travel.bike.objectId);
  if (here < 0 || parked < 0) return null;
  const crosswell = start === 'A';
  const point = distance => crosswell ? {u:200,v:-34+distance} : {u:264-distance,v:30};
  const {avatar,bike} = game.getAcceptedBodies();
  const riding = r.mode === 'riding';
  const empty = r.resource.units === 0;
  const pickup = empty && r.activeEpisode?.status === 'needs-packet';
  const returnBike = !riding && !pickup && (empty || here !== 2);
  const goal = pickup ? (parked === 2 ? 2 : 0) : returnBike ? parked : 2;
  const destination = pickup ? 'the support packet' : returnBike ? 'the parked bike' : 'the Waterline rail';
  const action = (command,text) => game.getAvailableInteractions().some(o=>o.type===command)
    ? {destination,command,text} : null;
  if (empty && riding) return action('DISMOUNT','Power is out. Dismount to fetch a support packet.');
  let target = point(goal === 0 ? 0 : 64);
  if (returnBike && here === parked) {
    const bikeOffset = STARTER_ROUTE_BIKE_OFFSETS[rooms[parked]];
    const avatarOffset = STARTER_ROUTE_AVATAR_OFFSETS[rooms[parked]];
    target = {u:bike.position.u+bikeOffset[0]-avatarOffset[0],
              v:bike.position.v+bikeOffset[1]-avatarOffset[1]};
  }
  let contact;
  if (here !== goal) {
    const first = here === 0 || (here === 1 && goal === 0);
    contact = road + (first ? ':from' : ':to');
    target = point(first ? 4 : 56);
  }
  const axis = (crosswell ? ['u','v'] : ['v','u']).find(k=>avatar.position[k]!==target[k]);
  if (axis) {
    const positive = avatar.position[axis]<target[axis];
    const heading = axis==='u' ? (positive?'east':'west') : (positive?'north':'south');
    return {destination,target,heading,text:(riding?'Ride ':'Walk ')+heading+' toward '+destination+'.'};
  }
  if (contact) return game.getAvailableContacts().some(c=>c.contactId===contact)
    ? {destination,target,contact,text:'Cross toward '+destination+'.'} : null;
  if (pickup) return action('COLLECT_PACKET','Collect a support packet for the stranded bike.');
  if (empty) return action('RESTORE_BIKE','Fit the packet to the parked bike.');
  if (returnBike) return action('MOUNT','Mount the bike for the outside approach.');
  if (riding) return action('DISMOUNT','Park at the rail to speak with Tovan.');
  if (game.getAvailableInteractions().some(o=>o.payload?.interactionId==='ASK_TOVAN'))
    return {destination,command:'STORY_INTERACT',interactionId:'ASK_TOVAN',text:'Ask Tovan about the road.'};
  return null;
}
