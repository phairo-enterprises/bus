/** Explicit geometry adapters over full v45. Runtime supplies a release token
 * derived from validated finalRelease; no global storyEvidence mutation. */
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {exampleReturnRepairInputs} from './example-return-repair-bindings.mjs';
import {exampleBinaryProfile,translatedEncounter} from './example-profile.mjs';
import {createObjectLocalTravelBinding} from './travel-contact.mjs';
import {decodeLocalBody,fp32ToBits} from './fp32-wire.mjs';
import {getFinalReleaseRouteLocalGeometry,FINAL_RELEASE_ROUTE_CAPABILITY,FINAL_RELEASE_ROUTE_OBJECT_IDS,FINAL_RELEASE_ROUTE_BIKE_OBJECT_IDS,FINAL_RELEASE_ROUTE_CONTACT_IDS,FINAL_RELEASE_ROUTE_CONTACTS,FINAL_RELEASE_ROUTE_AVATAR_OFFSETS,FINAL_RELEASE_ROUTE_BIKE_OFFSETS,FINAL_RELEASE_ROUTE_ROOM_CONTRACTS,FINAL_RELEASE_ROUTE_GATE,FINAL_RELEASE_ROUTE_ANCHORS} from './final-release-route-map.mjs';
export {FINAL_RELEASE_ROUTE_OBJECT_IDS,FINAL_RELEASE_ROUTE_BIKE_OBJECT_IDS} from './final-release-route-data.mjs';
const need=(v,c)=>{if(!v)throw Error(c);};
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
export {assertFinalReleaseRouteContact,assertFinalReleaseRoutePlacements} from './final-release-route-map.mjs';
function extendAdapter(old,offsets,startProfile){
 const {localMap,openBoundaries,closedBoundaries}=getFinalReleaseRouteLocalGeometry(startProfile),numeric=exampleBinaryProfile({id:'UNSELECTED-recovery-static-quarter',quantum:1/4,tie:'lower'});
 const projections=Object.fromEntries(Object.entries(offsets).map(([id,[offsetU,offsetV]])=>{const p=translatedEncounter(null,{offsetU,offsetV});return[id,{project:p.project,returnDelta:p.returnDelta}];}));
 const make=boundaries=>createObjectLocalTravelBinding({localMap,boundaries,numericForStaticObject:()=>numeric,projections}),open=make(openBoundaries),closed=make(closedBoundaries),isOpen=ctx=>ctx.storyEvidence.includes(FINAL_RELEASE_ROUTE_CAPABILITY),selected=ctx=>isOpen(ctx)?open:closed,use=id=>id==='node:J1'||FINAL_RELEASE_ROUTE_OBJECT_IDS.includes(id);
 const assertSide=(body,ctx)=>{if(isOpen(ctx)||!FINAL_RELEASE_ROUTE_OBJECT_IDS.includes(ctx.objectId))return;need(ctx.objectId==='old-service:V0','FINAL_RELEASE_ROUTE_CLOSED_PLACEMENT');need(body.position.u+offsets[ctx.objectId][0]+body.footprint.minU>=FINAL_RELEASE_ROUTE_GATE.a.u,'FINAL_RELEASE_ROUTE_CLOSED_PLACEMENT');};
 return Object.freeze({assertObjectId:id=>(use(id)?open:old).assertObjectId(id),assertPlacement(body,ctx){if(!use(ctx.objectId))return old.assertPlacement(body,ctx);selected(ctx).assertObjectId(ctx.objectId);assertSide(body,ctx);return selected(ctx).assertPlacement(body,ctx);},move(body,delta,ctx){if(!use(ctx.objectId))return old.move(body,delta,ctx);selected(ctx).assertObjectId(ctx.objectId);assertSide(body,ctx);const r=selected(ctx).move(body,delta,ctx);assertSide(r.state,ctx);return r;},handoff(body,ctx){return (FINAL_RELEASE_ROUTE_CONTACT_IDS.includes(ctx.contactId)?selected(ctx):old).handoff(body,ctx);}});
}
const cache=new WeakMap();
export function exampleFinalReleaseRouteInputs(options={}){
 const base=exampleReturnRepairInputs(options);if(cache.has(base))return cache.get(base);const startProfile=base.bindings.starterInitial.startProfile;
 const sourceHashes=Object.fromEntries(['final-release-route-data.mjs','final-release-route-map.mjs','example-final-release-route-bindings.mjs'].map(name=>[name,createHash('sha256').update(readFileSync(new URL(name,import.meta.url))).digest('hex')]));
 const {minimumClosedCenterU,...gateData}=FINAL_RELEASE_ROUTE_GATE;
 const gateDescriptor={...gateData,minimumClosedCenterUBits:fp32ToBits(minimumClosedCenterU)};
 const transform=o=>({kind:'translate',offsetBits:o.map(fp32ToBits)}),descriptor={...base.bindings.descriptor,schema:'unselected-final-release-route-bindings.v1',sourceHashes:{...base.bindings.descriptor.sourceHashes,...sourceHashes},contactTransforms:{avatar:{...base.bindings.descriptor.contactTransforms.avatar,...Object.fromEntries(Object.entries(FINAL_RELEASE_ROUTE_AVATAR_OFFSETS).map(([k,v])=>[k,transform(v)]))},bike:{...base.bindings.descriptor.contactTransforms.bike,...Object.fromEntries(Object.entries(FINAL_RELEASE_ROUTE_BIKE_OFFSETS).map(([k,v])=>[k,transform(v)]))}},finalReleaseRoute:{rooms:FINAL_RELEASE_ROUTE_ROOM_CONTRACTS,anchors:FINAL_RELEASE_ROUTE_ANCHORS,gate:gateDescriptor,capability:FINAL_RELEASE_ROUTE_CAPABILITY,scope:'actual exterior release road to Threeway Cairn and foot-only Archive reading landing; no Highfold, economy, enemy, new supply or complete M07 claim'}};
 const result=freeze({...base,bindings:{...base.bindings,descriptor,contactIds:[...base.bindings.contactIds,...FINAL_RELEASE_ROUTE_CONTACT_IDS],avatar:{...base.bindings.avatar,travel:{...base.bindings.avatar.travel,adapter:extendAdapter(base.bindings.avatar.travel.adapter,FINAL_RELEASE_ROUTE_AVATAR_OFFSETS,startProfile)}},bike:{...base.bindings.bike,travel:{...base.bindings.bike.travel,adapter:extendAdapter(base.bindings.bike.travel.adapter,FINAL_RELEASE_ROUTE_BIKE_OFFSETS,startProfile)}}}});cache.set(base,result);return result;
}
