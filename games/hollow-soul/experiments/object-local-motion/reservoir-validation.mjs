import {assertReservoirSampleState} from '../../engine-game/campaign/sample-fixture/integration.mjs';
/** Reconstructed candidate continuation validator derived from final-release validation.
 * Source envelope, bodies, recovery, encounter and histories remain checked.
 * Retains all envelope/body/recovery/combat/pocket/finite-credit checks.
 * Never relocates bodies or relabels travel to appease an older whitelist. */
import {campaignCatalog,assertCampaignCatalog} from '../../engine-game/campaign/catalog.mjs';
import {createCandidateValidation} from '../../engine-game/campaign/reservoir-candidate-validation.mjs';
import {CAMPAIGN_GEOMETRY_OBJECTS,CAMPAIGN_BIKE_OFFSETS} from '../../engine-game/campaign/geometry.mjs';
import {canonicalJson} from '../../engine-game/vendor/authority/state/canonical-json.js';
import {bitsToVector,decodeLocalBody} from './fp32-wire.mjs';
import {isCombatActive,assertCombatState,COMBAT_OBJECT_IDS} from './combat-state.mjs';
import {BIKE_POCKET_OBJECT_ID,BIKE_POCKET_FIXTURE,activeJourneyEncounter,journeyInScope,assertBikePocketProgression} from './bike-pocket-state.mjs';
import {foodOccurrencesFromResources} from './player-resource-state.mjs';
import {storyReleaseCatalog,storyOccurrenceFromRelease} from './story-release-state.mjs';
import {createCoreTaskLedger,reduceCoreTaskLedger} from './core-task-ledger.mjs';
import {REGIONAL_RECOVERY_SOURCES} from './regional-story-content.mjs';
import {assertRegionalData,assertRegionalPlacements,assertRegionalStoryState,REGIONAL_ROOM_BOUNDS,REGIONAL_BIKE_ROOMS} from './regional-story-state.mjs';
import {assertLaneTrialState,assertLaneTrialCatalog,laneTrialCatalog,laneTrialOccurrence} from './imperial-lane-trial-state.mjs';
import {assertImperialLaneTrialCapacity} from './imperial-course-capacity.mjs';
import {assertBikeNavigation} from './shared-navigation-profile.mjs';
import {FINAL_RELEASE_RULE_SCHEMA,FINAL_RELEASE_PHASE} from './final-release-content.mjs';
import {assertFinalReleaseCatalog,finalReleaseCatalog,assertFinalReleaseState,finalReleaseOccurrence} from './final-release-state.mjs';
import {FINAL_RELEASE_ROUTE_OBJECT_IDS,FINAL_RELEASE_ROUTE_BIKE_OBJECT_IDS} from './final-release-route-data.mjs';
import {assertFinalReleaseRoutePlacements} from './final-release-route-data.mjs';
import {assertReturnRepairState} from './return-repair-state.mjs';
import {SERVICE_ROUTE_OBJECT_IDS} from './service-route-data.mjs';
import {assertServiceRouteState,assertServiceRoutePlacements} from './service-route-state.mjs';
import {RETURN_WORKS_ROUTE_OBJECT_IDS} from './return-works-route-data.mjs';
import {assertReturnWorksState,assertReturnWorksPlacements} from './return-works-state.mjs';
import {IMPERIAL_ROUTE_OBJECT_IDS as IMPERIAL_OBJECT_IDS,IMPERIAL_ROUTE_BIKE_OBJECT_IDS as IMPERIAL_BIKE_OBJECT_IDS} from './imperial-route-data.mjs';
import {assertImperialStoryState,assertImperialPlacements} from './imperial-story-state.mjs';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),need=(v,c)=>{if(!v)throw Error(c);};
const strict=(v,keys,c)=>need(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k)),c);
const candidateValidators=new Map();
const rebuild=(catalog,events)=>{let r=createCoreTaskLedger(catalog);for(const e of events.toSorted((a,b)=>a.sequence-b.sequence))r=reduceCoreTaskLedger(r,e,catalog);return r;};
export function assertCampaignPresentationState(state,fixtureRole='hollow',expectedStartProfile,expectedWorkApproach){
 assertRegionalData(state);
 const r=state?.rules,id=v=>typeof v==='string'&&v.length>0&&v.length<=256,unit=(v,c)=>need(Number.isSafeInteger(v)&&v>=0,c);
 need(id(state?.matchId)&&Number.isSafeInteger(state.revision)&&state.revision>=0&&state.logicalTime===state.revision&&(state.revision===0?state.lastActionId===null:id(state.lastActionId)),'BIKE_POCKET_PRESENTATION_ENVELOPE');
 need(r?.schema===FINAL_RELEASE_RULE_SCHEMA&&state.phase===FINAL_RELEASE_PHASE&&state.lifecycle==='ACTIVE'&&id(r.bindingHash),'BIKE_POCKET_PRESENTATION_PROFILE');
 strict(r,['schema','bindingHash','bodies','travel','mode','resource','parkedAnchor','episodeSerial','activeEpisode','packetLedger','storyProgressionUnits','combat','encounter','pocketEncounter','playerResources','pocket','coreTasks','storyRelease','storyEvidence','regionalStory','laneTrial','imperialStory','bikeNavigation','returnWorks','serviceRoute','returnRepair','finalRelease','campaign','sampleFixture'],'BIKE_POCKET_RULES');
 strict(r.bodies,['avatar','bike'],'BIKE_POCKET_BODIES');strict(r.travel,['avatar','bike'],'BIKE_POCKET_TRAVEL');need(['riding','on-foot'].includes(r.mode),'BIKE_POCKET_MODE');
 const bodies={},identities={avatar:['recovery-avatar','recovery-avatar-own-plane','UNSELECTED-recovery-avatar-eighth'],bike:['recovery-own-bike','recovery-bike-own-plane','UNSELECTED-recovery-own-bike-eighth']};
 for(const role of ['avatar','bike']){const b=bodies[role]=decodeLocalBody(r.bodies[role]);need(['id','universeId','numericProfileId'].every((k,i)=>b[k]===identities[role][i])&&same(b.footprint,{minU:-.5,minV:-.5,maxU:.5,maxV:.5}),'BIKE_POCKET_BODY_IDENTITY');strict(r.travel[role],['objectId','storyEvidence'],'BIKE_POCKET_TRAVEL');const allowed=role==='avatar'?['node:J0','edge:C10',...COMBAT_OBJECT_IDS,'edge:G1R','node:J1',BIKE_POCKET_OBJECT_ID,...Object.keys(REGIONAL_ROOM_BOUNDS),...IMPERIAL_OBJECT_IDS,...RETURN_WORKS_ROUTE_OBJECT_IDS,...SERVICE_ROUTE_OBJECT_IDS,...FINAL_RELEASE_ROUTE_OBJECT_IDS,...CAMPAIGN_GEOMETRY_OBJECTS.map(o=>o.id)]:['node:J0','edge:C10','edge:G1R','node:J1',...REGIONAL_BIKE_ROOMS,...IMPERIAL_BIKE_OBJECT_IDS,...FINAL_RELEASE_ROUTE_BIKE_OBJECT_IDS,...Object.keys(CAMPAIGN_BIKE_OFFSETS)];need(allowed.includes(r.travel[role].objectId)&&same(r.travel[role].storyEvidence,[]),'BIKE_POCKET_TRAVEL');}
 assertCombatState(r.combat);assertBikeNavigation(r.bikeNavigation);const e=activeJourneyEncounter(r),inside=r.pocket.phase==='inside';
 need((r.travel.avatar.objectId===BIKE_POCKET_OBJECT_ID)===inside,'BIKE_POCKET_MEMBERSHIP');
 if(isCombatActive(r.combat))need(r.mode==='on-foot'&&(inside||COMBAT_OBJECT_IDS.includes(r.travel.avatar.objectId)),'BIKE_POCKET_COMBAT_SCOPE');
 for(const encounter of [r.encounter,...(r.pocketEncounter?[r.pocketEncounter]:[])])if(encounter.defense.held)need(encounter===e&&journeyInScope(r)&&!isCombatActive(r.combat),'BIKE_POCKET_GUARD_SCOPE');
 if(inside){const origin=bitsToVector(r.pocket.entry.originBits),a=bodies.avatar,f=a.footprint,b=BIKE_POCKET_FIXTURE.bounds;need(a.position.u-origin.u+f.minU>=b.minU&&a.position.u-origin.u+f.maxU<=b.maxU&&a.position.v-origin.v+f.minV>=b.minV&&a.position.v-origin.v+f.maxV<=b.maxV,'BIKE_POCKET_FOOTPRINT');}
 strict(r.resource,['units','capacityUnits'],'BIKE_POCKET_BIKE_RESOURCE');unit(r.resource.units,'BIKE_POCKET_BIKE_RESOURCE');need(Number.isSafeInteger(r.resource.capacityUnits)&&r.resource.capacityUnits>0&&r.resource.units<=r.resource.capacityUnits,'BIKE_POCKET_BIKE_RESOURCE');unit(r.episodeSerial,'BIKE_POCKET_RECOVERY');unit(r.storyProgressionUnits,'BIKE_POCKET_RECOVERY');
 need(Array.isArray(r.packetLedger),'BIKE_POCKET_PACKETS');let consumed=0,carried=0;
 for(let i=0;i<r.packetLedger.length;i++){const p=r.packetLedger[i],ordinal=i+1;strict(p,['id','episodeId','ordinal','targetBikeId','sourceId','restoreUnits','status'],'BIKE_POCKET_PACKET');need(p.id==='recovery-packet-'+ordinal&&p.episodeId==='recovery-episode-'+ordinal&&p.ordinal===ordinal&&p.targetBikeId===bodies.bike.id&&[REGIONAL_RECOVERY_SOURCES.J0.id,REGIONAL_RECOVERY_SOURCES[r.regionalStory.startProfile]?.id].includes(p.sourceId)&&Number.isSafeInteger(p.restoreUnits)&&p.restoreUnits>0&&p.restoreUnits<=r.resource.capacityUnits,'BIKE_POCKET_PACKET');if(p.status==='consumed'){need(carried===0,'BIKE_POCKET_PACKET_ORDER');consumed++;}else{need(p.status==='carried','BIKE_POCKET_PACKET_STATUS');carried++;}}
 need(consumed===r.storyProgressionUnits&&carried<=1,'BIKE_POCKET_RECOVERY');if(r.activeEpisode!==null){const a=r.activeEpisode;strict(a,['id','ordinal','targetBikeId','status','packetId'],'BIKE_POCKET_EPISODE');need(a.ordinal===r.episodeSerial&&a.id==='recovery-episode-'+r.episodeSerial&&a.targetBikeId===bodies.bike.id&&r.episodeSerial===consumed+1&&r.resource.units===0,'BIKE_POCKET_EPISODE');need(a.status==='needs-packet'?(a.packetId===null&&carried===0&&r.packetLedger.length===consumed):(a.status==='carrying'&&a.packetId==='recovery-packet-'+a.ordinal&&carried===1&&r.packetLedger.length===r.episodeSerial),'BIKE_POCKET_EPISODE_PACKET');}else need(r.episodeSerial===consumed&&carried===0&&r.resource.units>0,'BIKE_POCKET_EPISODE');
 if(r.mode==='on-foot'||r.activeEpisode!==null)need(same(r.parkedAnchor,{body:r.bodies.bike,travel:r.travel.bike}),'BIKE_POCKET_PARKED_ANCHOR');else need(r.parkedAnchor===null,'BIKE_POCKET_PARKED_ANCHOR');
 if(r.mode==='riding')need(r.travel.avatar.objectId===r.travel.bike.objectId&&bodies.avatar.position.u-bodies.bike.position.u===100&&bodies.avatar.position.v-bodies.bike.position.v===80,'BIKE_POCKET_DOCKING');
 assertRegionalPlacements(r);assertImperialPlacements(r);assertReturnWorksPlacements(r);assertServiceRoutePlacements(r);assertFinalReleaseRoutePlacements(r);assertRegionalStoryState(r,{logicalTime:state.logicalTime,lastActionId:state.lastActionId});
 // Only the compatibility task ledger is reconstructed for the retained v38
 // progression validator. The REAL bodies, travel, placements, resources,
 // gate state and all histories pass unchanged. No old room is substituted.
 const context={logicalTime:state.logicalTime,lastActionId:state.lastActionId};
 assertCampaignCatalog(r.coreTasks.catalog,fixtureRole);
 assertLaneTrialState(r,context,expectedStartProfile);assertImperialLaneTrialCapacity(r);
 assertImperialStoryState(r,context,expectedWorkApproach);assertReturnWorksState(r,context);assertServiceRouteState(r,context);assertReturnRepairState(r,context);assertFinalReleaseState(r,context);
 const known=foodOccurrencesFromResources(r.playerResources);
 if(r.storyRelease.phase==='released')known.push(storyOccurrenceFromRelease(r.storyRelease.steps[2]));
 assertBikePocketProgression({...r,coreTasks:rebuild(storyReleaseCatalog(fixtureRole),known)},storyReleaseCatalog(fixtureRole),context);
 const all=[...known,...r.laneTrial.attempts.filter(a=>a.status==='completed').map(laneTrialOccurrence)];
 if(r.finalRelease.record)all.push(finalReleaseOccurrence(r.finalRelease.record));
 // Full real ledger is verified independently, including source+campaign causes.
 const candidateKey=fixtureRole+':'+r.regionalStory.startProfile;
 // Metadata is already pinned above; reuse only geometry/ledger validators, never state.
 if(!candidateValidators.has(candidateKey))candidateValidators.set(candidateKey,createCandidateValidation({initialBodies:r.bodies,startProfile:r.regionalStory.startProfile,fixtureRole}));
 const candidate=candidateValidators.get(candidateKey);
 const extensionIDs=new Set(CAMPAIGN_GEOMETRY_OBJECTS.map(o=>o.id));
 for(const role of ['avatar','bike'])if(extensionIDs.has(r.travel[role].objectId)){
  need(r.finalRelease.record!==null,'CAMPAIGN_SOURCE_RELEASE_REQUIRED');
  candidate.assertExtensionPlacement(r.bodies[role],r.travel[role],role);
 }
 candidate.assertCombinedLedger(state);assertReservoirSampleState(state);
 const source=[...r.regionalStory.records,...r.regionalStory.recoveryPickups,r.regionalStory.firstDeparture,...r.storyRelease.steps,...r.playerResources.events,r.pocket.arrival,r.pocket.entry,r.pocket.return,r.encounter.started,r.pocketEncounter?.started,...r.encounter.hitLedger,...(r.pocketEncounter?.hitLedger??[]),...r.laneTrial.attempts.flatMap(a=>a.events),...r.imperialStory.records,r.imperialStory.arrival,r.imperialStory.parking,...r.returnWorks.records,...r.returnWorks.cycle.updates,...r.serviceRoute.records,...r.returnRepair.records,r.finalRelease.record,r.finalRelease.notice].filter(Boolean);
 for(const c of [...r.campaign.records,...r.campaign.dialogueReceipts])need(!source.some(s=>s.actionID===c.actionID||s.sequence===c.sequence),'CAMPAIGN_SOURCE_CAUSE_COLLISION');
 return r;
}
