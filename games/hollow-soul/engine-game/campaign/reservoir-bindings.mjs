// Versioned AF07 sample restoration; the original bindings remain available for old saves.
/** Explicit reconstructed source+candidate binding. No old file/save migration.
 * Context evidence is trusted plugin input, NOT a player command. The plugin
 * must derive it from validated source release + campaign records. This binding
 * never grants tokens, supplies, healing, new economic rules or body relocation. */
import {readFileSync} from 'node:fs';import {createHash} from 'node:crypto';
import {exampleLongRouteInputs} from '../../experiments/object-local-motion/example-long-route-bindings.mjs';
import {FINAL_RELEASE_ROUTE_CAPABILITY} from '../../experiments/object-local-motion/final-release-route-data.mjs';
import {campaignCatalog} from './catalog.mjs';
import {createCampaignGeometryAdapter,CAMPAIGN_GEOMETRY_OBJECTS,CAMPAIGN_GEOMETRY_CONTACTS,CAMPAIGN_GEOMETRY_OFFSETS,CAMPAIGN_BIKE_OFFSETS} from './geometry.mjs';
import {createPlacedCampaignExtension} from './data/extension-binding.mjs';
const need=(v,c)=>{if(!v)throw Error(c);},freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
const extensionIds=new Set(CAMPAIGN_GEOMETRY_OBJECTS.map(o=>o.id)),contactIds=new Set(CAMPAIGN_GEOMETRY_CONTACTS.map(c=>c.id));
const approach=['towpath','highfold','overweir','crane','gauge-stair','reservoir'],ready=['station-approach','station','public-gallery','test-gallery','shelter-gallery'],feeds=['PUBLIC_FEED_ISOLATED','TEST_FLOOR_ISOLATED','SHELTER_FEED_ISOLATED'];
export const CAMPAIGN_ROOM_REQUIREMENTS=freeze(Object.fromEntries(CAMPAIGN_GEOMETRY_OBJECTS.map(o=>{const name=o.id.slice('campaign:'.length);return [o.id,['E1',FINAL_RELEASE_ROUTE_CAPABILITY,...(approach.includes(name)?['RESERVOIR_APPROACH_OPEN']:ready.includes(name)?['RESERVOIR_APPROACH_OPEN','RESERVOIR_READY']:['intake','regulator'].includes(name)?['RESERVOIR_APPROACH_OPEN','RESERVOIR_READY',...feeds]:['dry-exit','return-walk','crane-return'].includes(name)?['RESERVOIR_APPROACH_OPEN','RESERVOIR_READY',...feeds,'FINAL_PRESERVE_COMMITTED']:[])]];})));
function extendAdapter(old,{startProfile,role}){
 const candidate=createCampaignGeometryAdapter({startProfile,role});
 const use=id=>extensionIds.has(id)||id==='old-service:J0'||role==='avatar'&&id==='old-service:A0';
 function guard(id,ctx){if(!extensionIds.has(id))return;const object=CAMPAIGN_GEOMETRY_OBJECTS.find(o=>o.id===id);need(role==='avatar'||object.access.bike,'CAMPAIGN_BIKE_FLOOR');need(Array.isArray(ctx.storyEvidence)&&CAMPAIGN_ROOM_REQUIREMENTS[id].every(t=>ctx.storyEvidence.includes(t)),'CAMPAIGN_ROOM_CAPABILITY');}
 function origin(body,ctx){guard(ctx.objectId,ctx);if(!extensionIds.has(ctx.objectId))old.assertPlacement(body,{objectId:ctx.objectId,storyEvidence:ctx.storyEvidence});}
 return Object.freeze({
 assertObjectId:id=>(use(id)?candidate:old).assertObjectId(id),
 assertPlacement(body,ctx){if(!use(ctx.objectId))return old.assertPlacement(body,{objectId:ctx.objectId,storyEvidence:ctx.storyEvidence});origin(body,ctx);return candidate.assertPlacement(body,ctx);},
 move(body,delta,ctx){if(!use(ctx.objectId))return old.move(body,delta,ctx);origin(body,ctx);return candidate.move(body,delta,ctx);},
 handoff(body,ctx){if(!contactIds.has(ctx.contactId))return old.handoff(body,ctx);const c=CAMPAIGN_GEOMETRY_CONTACTS.find(c=>c.id===ctx.contactId);need(c.objects.includes(ctx.fromObjectId),'CAMPAIGN_CONTACT_ORIGIN');const to=c.objects.find(id=>id!==ctx.fromObjectId);origin(body,{...ctx,objectId:ctx.fromObjectId});guard(to,ctx);return candidate.handoff(body,ctx);}
 });
}
const cache=new WeakMap();
export function reservoirCampaignInputs(options={}){
 const base=exampleLongRouteInputs(options);if(cache.has(base))return cache.get(base);const startProfile=base.bindings.starterInitial.startProfile,role=base.bindings.laneTrial.soulRole;
 const paths=['reservoir-bindings.mjs','geometry.mjs','data/geometry.mjs','data/extension-binding.mjs','data/extension.mjs','catalog.mjs','reservoir-progression.mjs','reservoir-dialogue.mjs','sample-fixture/data.mjs','sample-fixture/native-state.mjs','sample-fixture/native-consequence.mjs','sample-fixture/integration.mjs'];
 const sourceHashes=Object.fromEntries(paths.map(name=>['campaign/'+name,createHash('sha256').update(readFileSync(new URL(name,import.meta.url))).digest('hex')]));
 const descriptor={...base.bindings.descriptor,schema:'reconstructed-campaign-reservoir-bindings.v1',sourceHashes:{...base.bindings.descriptor.sourceHashes,...sourceHashes},campaign:{status:'provisional source-derived geometry and progression; no exact restoration claim',extension:createPlacedCampaignExtension(),roomRequirements:CAMPAIGN_ROOM_REQUIREMENTS,avatarOffsets:CAMPAIGN_GEOMETRY_OFFSETS,bikeOffsets:CAMPAIGN_BIKE_OFFSETS,contactIds:[...contactIds],coreTasks:campaignCatalog(role)}};
 const result=freeze({...base,bindings:{...base.bindings,descriptor,coreTasks:campaignCatalog(role),contactIds:[...base.bindings.contactIds,...contactIds],avatar:{...base.bindings.avatar,travel:{...base.bindings.avatar.travel,adapter:extendAdapter(base.bindings.avatar.travel.adapter,{startProfile,role:'avatar'})}},bike:{...base.bindings.bike,travel:{...base.bindings.bike.travel,adapter:extendAdapter(base.bindings.bike.travel.adapter,{startProfile,role:'bike'})}}}});cache.set(base,result);return result;
}
export const campaignInputs=reservoirCampaignInputs;
