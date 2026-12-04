import {exampleRouteId,placeCityExamples} from './city-example-layout.js';

// The host owns berth assignment. An asynchronous device directory can enrich
// the matching compilation and its subscription without moving a physical body.
export function sharedCityPlaces(base,bulletin,directory){
  const places=placeCityExamples(base,[]);
  const slots=new Map(places.map(p=>[p.id,p]));
  const details=new Map((directory??[]).map(row=>[row.id,row]));
  const seen=new Set(),occupied=new Set();
  for(const host of bulletin){
    const id=host?.exampleId;
    if(typeof id!=='string'||!id||seen.has(id)||typeof host.id!=='string'||occupied.has(host.id)||
      !host.arrival||![host.x,host.y,host.z,host.arrival.x,host.arrival.y,host.arrival.z].every(Number.isFinite))
      throw Error('Invalid host city bulletin.');
    seen.add(id);occupied.add(host.id);
    const route=exampleRouteId(id),detail=details.get(id);
    let p=slots.get(host.id);
    if(!p){
      p={id:host.id,type:host.type??'district',color:host.color??'#78d4bf',exampleOnly:true};
      places.push(p);
    }else if(p.type!=='city')throw Error('Invalid host city berth.');
    const row={...detail,...host.exampleRow,id,title:host.name,
      basis:host.exampleBasis??host.exampleRow?.basis??detail?.basis??'',
      scope:host.exampleScope??host.exampleRow?.scope??detail?.scope??'shared',
      destination:host.exampleDestination??host.exampleRow?.destination??detail?.destination,
      visits:host.exampleVisits??host.exampleRow?.visits??detail?.visits??[],
      subscribers:host.cityProfile?.subscribers??host.exampleRow?.subscribers??null,
      outsideEdition:host.cityProfile?.outsideEdition??null,
      outsideRevision:host.cityProfile?.outsideRevision??null,
      platePoints:host.cityProfile?.platePoints??null,
      residentSubscribers:host.cityProfile?.residentSubscribers??null,
      participantSubscribers:host.cityProfile?.participantSubscribers??null,
      usage:host.cityProfile?.usage??host.exampleRow?.usage??null,
      subscribed:detail?.subscribed??null,
      ...(host.exampleMembers?{members:host.exampleMembers}:{})};
    Object.assign(p,{x:host.x,y:host.y,z:host.z,arrival:{...host.arrival},name:row.title,
      exampleId:id,exampleRouteId:route,exampleScope:row.scope,exampleVisits:row.visits,
      exampleBasis:row.basis,exampleDestination:row.destination,exampleRow:row,cityProfile:host.cityProfile,
      ...(host.cityAttachments?{cityAttachments:host.cityAttachments}:{}),
      ...(host.workshopGeometry?{workshopGeometry:host.workshopGeometry}:{})});
  }
  return places;
}
