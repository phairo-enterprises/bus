// AF10B preparation. The existing bar reducer owns occupancy and closure.
// A marker is not an offer, and a closed spur is not worker clearance.
import {SEVER_LOCAL_SPURS_V2} from './multi-room-data.mjs';
import {CAMPAIGN_GEOMETRY_OFFSETS} from '../data/geometry.mjs';
import {footItinerary} from '../foot-itinerary.mjs';

const sites={
  'campaign:shelter-gallery':['south notch','shelter gallery','The bar control is beside the brace pin. Pinning the brace is a separate action.'],
  'campaign:test-gallery':['low ledge','test gallery','The bar control is northeast of the sled control. Lowering the bar does not stop the sled.'],
  'campaign:intake':['lower step','intake bridge','The bar control is northeast of the bridge center. The main crossing stays open.']
};
const stationRooms=new Set([...Object.keys(sites),'campaign:station','campaign:public-gallery','campaign:regulator']);

export function barGuide(r,game,page){
  const room=r.travel.avatar.objectId, bars=r.maintenanceBars;
  if(!bars || !stationRooms.has(room) || r.laneTrial?.activeAttemptId ||
     r.campaign.tokens.includes('FINAL_PRESERVE_COMMITTED') ||
     r.transferPreparation?.records.length || r.shelterBrace?.phase==='carried') return page;
  const pending=SEVER_LOCAL_SPURS_V2.filter(s=>!bars.closed[s.objectId]);
  const local=pending.find(s=>s.objectId===room);
  const underway=bars.records.length>0 && r.testSled?.verified &&
    ['PUBLIC_FEED_ISOLATED','TEST_FLOOR_ISOLATED','SHELTER_FEED_ISOLATED'].every(t=>r.campaign.tokens.includes(t));
  // Prefer the local control. After the last closure the reservoir guide takes over.
  const next=local || (underway && pending[0]);
  if(!next) return page;
  const {objectId,control}=next, [du,dv]=CAMPAIGN_GEOMETRY_OFFSETS[objectId];
  const [name,place,hint]=sites[objectId], target={u:control.u-du,v:control.v-dv};
  const destination='the '+name+' in the '+place;
  const path=footItinerary(r,{objectId,anchor:target,id:'LOWER_MAINTENANCE_BAR',label:destination});
  if(!path.available) return page;
  const lines=[...(page?.lines??[])];
  let route=page?.route;
  if(local){
    const p=game.getAcceptedBodies().avatar.position;
    const here=p.u===target.u && p.v===target.v;
    const offered=here && game.getAvailableInteractions().some(o=>
      o.type==='LOWER_MAINTENANCE_BAR' && o.payload?.objectId===objectId);
    lines.push({speaker:'MAINTENANCE',text:offered
      ? hint+' Closing this spur does not confirm worker clearance.'
      : here?'The '+name+' bar is unavailable. '+hint:hint});
    if(!route && underway && !here)
      route={destination,target,text:'Approach the '+name+' control.'};
    if(!route && underway && offered)
      route={destination,target,command:'LOWER_MAINTENANCE_BAR',payload:{objectId},text:'Lower the bar across the '+name+'.'};
  }else if(!route){
    const step=path.steps[0];
    if(!step) return page;
    const contact=step.contactId;
    const through=step.toObjectId==='campaign:station'?'Quiet Station':sites[step.toObjectId]?.[1];
    if(!through) return page;
    const passage=through==='Quiet Station'?through:'the '+through;
    const available=game.getAvailableContacts().some(c=>c.contactId===contact);
    route={destination,target:step.ownPlaneCue,...(available?{contact}:{}),
      text:(available?'Cross to ':'Find the passage to ')+passage+' for '+destination+'.'};
  }
  if(route && !page?.route) lines.push({speaker:'ROUTE',text:route.text});
  return {...(page??{label:'Maintenance bars'}),lines,...(route?{route}:{})};
}
