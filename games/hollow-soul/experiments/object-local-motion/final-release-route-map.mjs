/** New copied J1 west aperture; inherited service gate alternatives remain
 * intact. Old source maps and adapters are never modified. */
import {compileLocalBoundaries} from '../../engine-game/map-design/compile-local-boundaries.mjs';
import {getServiceRouteLocalGeometry} from './service-route-map.mjs';
import {FINAL_RELEASE_ROUTE_OBJECTS,FINAL_RELEASE_ROUTE_CONTACTS,FINAL_RELEASE_ROUTE_OBJECT_IDS,FINAL_RELEASE_ROUTE_GATE,FINAL_RELEASE_ROUTE_ROOM_CONTRACTS,FINAL_RELEASE_ROUTE_CAPABILITY} from './final-release-route-data.mjs';
export * from './final-release-route-data.mjs';
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
const cache=new Map();
export function getFinalReleaseRouteLocalGeometry(startProfile='A'){
 if(!['A','B'].includes(startProfile))throw Error('FINAL_RELEASE_ROUTE_PROFILE');
 if(!cache.has(startProfile)){
  const previous=getServiceRouteLocalGeometry(startProfile),localMap={...previous.localMap,scope:'UNSELECTED Old Service Road, Threeway Cairn and Archive reading landing; no later-region connection',objects:[...previous.localMap.objects,...FINAL_RELEASE_ROUTE_OBJECTS],contacts:[...previous.localMap.contacts,...FINAL_RELEASE_ROUTE_CONTACTS]};
  const generated=compileLocalBoundaries(localMap);
  const extend=prior=>({...prior,objects:[...prior.objects.map(o=>o.objectId==='node:J1'?generated.objects.find(g=>g.objectId===o.objectId):o),...generated.objects.filter(o=>FINAL_RELEASE_ROUTE_OBJECT_IDS.includes(o.objectId))]});
  const close=b=>({...b,objects:b.objects.map(o=>o.objectId===FINAL_RELEASE_ROUTE_GATE.objectId?{...o,segments:[...o.segments,{id:FINAL_RELEASE_ROUTE_GATE.id,a:FINAL_RELEASE_ROUTE_GATE.a,b:FINAL_RELEASE_ROUTE_GATE.b,kind:'solid',contactIds:[]}]}:o)});
  const openBoundaries=extend(previous.openBoundaries),closedBoundaries=close(extend(previous.closedBoundaries));
  cache.set(startProfile,freeze({localMap,openBoundaries,closedBoundaries,boundaries:closedBoundaries}));
 }
 return cache.get(startProfile);
}

