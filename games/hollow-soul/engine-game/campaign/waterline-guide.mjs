// Quiet Station Player v23, waterline.mjs. Use the accepted Crosswell contact
// positions for the on-foot round trip. Each row names the two rooms joined
// by the contact, so the same road can be followed in either direction.
const trail = [
  ['campaign:highfold','Highfold','campaign:towpath-highfold',160,222],
  ['campaign:towpath','Upper Towpath','campaign:towpath-entry',160,184],
  ['old-service:J0','Threeway Cairn','old-service:cairn',160,176],
  ['old-service:N0','Old Service Road','old-service:north',160,136],
  ['old-service:L0','Turning landing','old-service:landing',164,132],
  ['old-service:V0','East road','old-service:entry',190,132],
  ['node:J1','Junction','G1R:to',200,118],
  ['edge:G1R','G1R','G1R:from',200,38],
  ['node:J0','Waterline']
];

export function waterlineGuide(r,position,contacts,interactions) {
  const actor = r.bodies.avatar.id;
  const owns = fact => r.campaign.facts.some(f => f.actorID === actor && f.fact === fact);
  if (!owns('PROVISIONAL_ROUTE_COMPLETE') || owns('REPORTED_TOVAN_ON_DUTY')) return null;
  if (!r.campaign.records.some(record => record.actorID === actor && record.interactionId === 'COMMIT_PRESERVE')) return null;
  const home = owns('SAW_TOVAN_ON_DUTY');
  const room = r.travel.avatar.objectId;
  const index = trail.findIndex(([id]) => id === room);
  if (index < 0) return null;
  const destination = home ? 'Nell at Highfold' : 'Tovan at the Waterline rail';
  const next = index + (home ? -1 : 1);
  let u,v,contact,label;
  if (trail[next]) {
    [, ,contact,u,v] = trail[Math.min(index,next)];
    label = trail[next][1];
  } else {
    [u,v] = home ? [160,240] : [200,30];
    label = destination;
  }
  const riding = r.mode === 'riding';
  const park = riding && home && room === 'old-service:J0';
  if (park) {
    u=160; v=180; label='the parking place at Threeway Cairn';
  } else if (riding && contact) {
    // The original rider crosses G1R with both footprints inside the contact.
    if (contact === 'G1R:from') v=41;
    if (contact === 'G1R:to') v=125;
    if (contact === 'old-service:cairn') v=174;
    if (contact === 'old-service:north') v=134;
  }
  const target = {u,v};
  if (riding && r.resource.units === 0) return {destination,target,command:'DISMOUNT',text:'Dismount to continue on foot.'};
  // At both elbows, reach the center of the landing before changing axis.
  const verticalFirst = (!home && room === 'old-service:L0') || (home && room === 'node:J1');
  const axes = verticalFirst ? ['v','u'] : ['u','v'];
  const axis = axes.find(key => position[key] !== target[key]);
  if (axis) {
    const positive = position[axis] < target[axis];
    const heading = axis === 'u' ? (positive?'east':'west') : (positive?'north':'south');
    const verb = r.mode === 'riding' ? 'Ride' : 'Walk';
    return {destination,target,heading,text:verb+' '+heading+' toward '+label+'.'};
  }
  if (park) return {destination,target,command:'DISMOUNT',text:'Park at Threeway Cairn and take the towpath to Nell.'};
  if (contact) {
    if (contacts().some(c => c.contactId === contact)) {
      return {destination,target,contact,text:'Cross to '+label+'.'};
    }
    if (riding) return {destination,target,command:'DISMOUNT',text:'Dismount to approach the crossing to '+label+' on foot.'};
    return {destination,target,text:'The crossing to '+label+' is unavailable.'};
  }
  if (r.mode === 'riding') return {destination,target,command:'DISMOUNT',text:'Dismount to speak with '+(home?'Nell.':'Tovan.')};
  const interactionId = home ? 'REPORT_TOVAN_ON_DUTY' : 'OBSERVE_TOVAN_ON_DUTY';
  const offer = interactions().find(o => o.payload?.interactionId === interactionId);
  if (!offer) return {destination,target,text:'The conversation with '+(home?'Nell':'Tovan')+' is unavailable.'};
  return {destination,target,interactionId,text:home?'Tell Nell what happened at the Waterline rail.':'Observe Tovan on duty at the rail.'};
}
