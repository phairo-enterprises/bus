/** Geometry-only candidate. Explicit opt-in; does not grant tokens or operate
 * story mechanisms. Source gameplay adapters remain authoritative elsewhere. */
import {getFinalReleaseRouteLocalGeometry} from '../../experiments/object-local-motion/final-release-route-map.mjs';
import {compileLocalBoundaries} from '../map-design/compile-local-boundaries.mjs';
import {createObjectLocalTravelBinding} from '../../experiments/object-local-motion/travel-contact.mjs';
import {exampleBinaryProfile,translatedEncounter} from '../../experiments/object-local-motion/example-profile.mjs';
import {CAMPAIGN_GEOMETRY_OBJECTS as objects,CAMPAIGN_GEOMETRY_CONTACTS as contacts,CAMPAIGN_GEOMETRY_OFFSETS as offsets,CAMPAIGN_BIKE_OFFSETS} from './data/geometry.mjs';
export * from './data/geometry.mjs';
const cache=new Map();
export function getCampaignLocalGeometry(startProfile='A'){
 if(!['A','B'].includes(startProfile))throw Error('CAMPAIGN_GEOMETRY_PROFILE');if(cache.has(startProfile))return cache.get(startProfile);
 const prior=getFinalReleaseRouteLocalGeometry(startProfile),localMap={...prior.localMap,scope:'provisional reconstructed continuation, geometry only',objects:[...prior.localMap.objects,...objects],contacts:[...prior.localMap.contacts,...contacts]},generated=compileLocalBoundaries(localMap),ids=new Set(['old-service:A0','old-service:J0',...objects.map(o=>o.id)]);
 const extend=b=>({...b,objects:[...b.objects.filter(o=>!ids.has(o.objectId)),...generated.objects.filter(o=>ids.has(o.objectId))]});
 const result={localMap,openBoundaries:extend(prior.openBoundaries),closedBoundaries:extend(prior.closedBoundaries)};result.boundaries=result.closedBoundaries;cache.set(startProfile,result);return result;
}
export function createCampaignGeometryAdapter({startProfile='A',role='avatar'}={}){
 if(!['avatar','bike'].includes(role))throw Error('CAMPAIGN_GEOMETRY_ROLE');const geometry=getCampaignLocalGeometry(startProfile),o=role==='avatar'?offsets:CAMPAIGN_BIKE_OFFSETS,numeric=exampleBinaryProfile({id:'UNSELECTED-recovery-static-quarter',quantum:1/4,tie:'lower'});
 const localMap=geometry.localMap,boundaries=geometry.openBoundaries,projections=Object.fromEntries(Object.entries(o).map(([id,[offsetU,offsetV]])=>{const p=translatedEncounter(null,{offsetU,offsetV});return[id,{project:p.project,returnDelta:p.returnDelta}];}));
 return createObjectLocalTravelBinding({localMap,boundaries,numericForStaticObject:()=>numeric,projections});
}
