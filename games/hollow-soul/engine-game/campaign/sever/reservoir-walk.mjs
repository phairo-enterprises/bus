// Connect the original Sever inlet check with its on-foot Crane Shelf exit.
// Existing contacts and inlet actions still decide when a crossing or check succeeds.
import {INLET_FIXTURES} from '../public-inlet/preparation-fixtures.mjs';
import {SEVER_LOCAL_SPURS_V2} from './multi-room-data.mjs';

const stationRoute={
  'campaign:shelter-gallery':['shelter-gallery',270,232,'Quiet Station'],
  'campaign:public-gallery':['public-gallery',270,248,'Quiet Station'],
  'campaign:intake':['intake',300,240,'the test gallery'],
  'campaign:test-gallery':['test-gallery',280,240,'Quiet Station'],
  'campaign:station':['station-entrance',252,240,'the station approach'],
  'campaign:station-approach':['crane-station-approach',224,240,'Crane Shelf']
};

export function reservoirWalk(r,position,contacts,interactions) {
  if(r.mode!=='on-foot' || r.pocket.phase==='inside' || !r.testSled.verified ||
    r.campaign.tokens.includes('FINAL_PRESERVE_COMMITTED') ||
    !r.campaign.tokens.includes('PUBLIC_FEED_ISOLATED') ||
    !SEVER_LOCAL_SPURS_V2.every(s=>r.maintenanceBars.closed[s.objectId])) return null;
  const actor=r.bodies.avatar.id, room=r.travel.avatar.objectId;
  const observed=r.publicInlet.outlet?.actorID===actor;
  const destination=observed?'Crane Shelf':'the reservoir public outlet';
  let next=stationRoute[room], action;
  if(room==='campaign:crane'){
    if(observed) return {destination,arrived:true,text:'At Crane Shelf. The three maintenance bars are down, the sled is settled, and the public outlet was flowing when checked.'};
    next=['crane-gauge',220,244,'the gauge stair'];
  }
  if(room==='campaign:gauge-stair') next=observed?['crane-gauge',220,244,'Crane Shelf']:['gauge-reservoir',220,262,'the reservoir'];
  if(room==='campaign:reservoir'){
    if(observed) next=['gauge-reservoir',220,262,'the gauge stair'];
    else {
      const traced=r.publicInlet.junction?.actorID===actor;
      const f=traced?INLET_FIXTURES.outlet:INLET_FIXTURES.junction;
      action=traced?'OBSERVE_PUBLIC_OUTLET':'TRACE_INLET_JUNCTION';
      next=[null,f.u,f.v,traced?'the public outlet':'the inlet junction'];
    }
  }
  if(!next) return null;
  const [edge,u,v,label]=next,target={u,v};
  // Clear the closed spur entrances before turning across a gallery.
  const verticalFirst=room==='campaign:shelter-gallery'||room==='campaign:test-gallery'||room==='campaign:intake'||room==='campaign:station'||
    (room==='campaign:reservoir' && !observed);
  for(const axis of (verticalFirst?['v','u']:['u','v'])){
    if(position[axis]===target[axis]) continue;
    const positive=position[axis]<target[axis];
    const heading=axis==='u'?(positive?'east':'west'):(positive?'north':'south');
    return {destination,target,heading,text:'Walk '+heading+' toward '+label+'.'};
  }
  if(action){
    const offer=interactions().find(o=>o.type===action);
    if(offer) return {destination,target,command:action,text:action==='TRACE_INLET_JUNCTION'?'Trace the gravity inlet at the junction.':'Check whether water still flows at the public outlet.'};
  } else {
    const contact='campaign:'+edge;
    if(contacts().some(o=>o.contactId===contact)) return {destination,target,contact,text:'Cross to '+label+'.'};
  }
  return {destination,target,text:'The way to '+label+' is unavailable here.'};
}
