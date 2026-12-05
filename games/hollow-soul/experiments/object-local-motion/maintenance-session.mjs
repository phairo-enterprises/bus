import {BAR_ACTIONS,initialNativeBars,assertNativeBars,advanceNativeBars,nativeBarOptions,assertNativeBarPlacement,preflightNativeBars} from '../../engine-game/campaign/sever/native-bars.mjs';
import {cycleLabels,cycleOptions,validateCycle,checkLoadedMovement} from '../../engine-game/campaign/transfer/recoverable-cycle.mjs';
import { testFloorContent } from '../../engine-game/campaign/test-floor/content.mjs';
import {DOCKET_TYPES,initialWaterlineWork,docketOptions,advanceDocket,validateDocket} from '../../engine-game/campaign/docket/chapter.mjs';
import {surveyActions,surveyOptions,surveyRecord,assertSurvey} from '../../engine-game/campaign/waterline-survey.mjs';
import {handlingActions,advanceHandling,validateHandling,handlingOptions,checkCarry} from '../../engine-game/campaign/transfer/handling.mjs';
import {initialTransferPreparation} from '../../engine-game/campaign/transfer/preparation.mjs';
import { INLET_ACTIONS, initialNativeInlet, advanceNativeInlet, assertNativeInlet, nativeInletOptions } from '../../engine-game/campaign/public-inlet/native-inlet.mjs';
import { SLED_ACTIONS, initialNativeSled, advanceNativeSled, nativeSledOptions, assertNativeSled, preflightNativeSled } from '../../engine-game/campaign/test-floor/native-sled.mjs';
import { BRACE_ACTIONS, initialNativeBrace, advanceNativeBrace, nativeBraceOptions, hasOwnPinnedBrace, assertNativeBrace } from '../../engine-game/campaign/shelter-brace/native-state.mjs';
// Versioned campaign authority with the retained physical reservoir sample.
import {SAMPLE_ACTIONS,initialNativeSample,advanceReservoirSample,reservoirSampleOptions,assertReservoirSampleHandoff} from '../../engine-game/campaign/sample-fixture/integration.mjs';
import {CAMPAIGN_GEOMETRY_CONTACTS} from '../../engine-game/campaign/data/geometry.mjs';
import {campaignCatalog,assertCampaignCatalog} from '../../engine-game/campaign/catalog.mjs';
import {createPlacedCampaignExtension} from '../../engine-game/campaign/data/firsthand-binding.mjs';
import {createCampaignProgression} from '../../engine-game/campaign/firsthand-progression.mjs';
const campaign=createCampaignProgression(createPlacedCampaignExtension());
/** RECONSTRUCTED INTEGRATED CANDIDATE, explicitly derived from long-route-session.
 * Original source/canonical files unchanged. Provisional continuation geometry and
 * operations share the SAME runtime, journal and single post-effect path. */
/** NEW integrated receiving repair derivative of unchanged connected v44 Service Route authority.
 * One LocalRuntime, one accepted aggregate and one persisted action journal.
 * Existing reducers remain unchanged. Course trace is gameplay provenance,
 * never a nested session or a second core-task ledger. No old replay migration. */
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {LocalRuntime} from './long-route-local-runtime.mjs';
import {canonicalJson} from '../../engine-game/vendor/authority/state/canonical-json.js';
import {hashValue} from '../../engine-game/vendor/authority/state/hash-state.js';
import {createMatchState} from '../../engine-game/vendor/authority/state/create-match-state.js';
import {registerRuleset} from '../../engine-game/vendor/authority/rules/registry.js';
import {assertBaseInvariants} from '../../engine-game/vendor/authority/rules/assert-invariants.js';
import {PROTOCOL_ID,PROTOCOL_VERSION} from '../../engine-game/vendor/authority/protocol/constants.js';
import {encodeLocalBody,decodeLocalBody,vectorToBits,bitsToVector} from './fp32-wire.mjs';
import {COMBAT_FIXTURE,assertCombatBindings,assertCombatState,createInitialCombatState,advanceCombatState,isCombatActive} from './combat-state.mjs';

import {assertSoulProgressPayload,assertFoodBindings} from './soul-progress-state.mjs';
import {assertJourneyEncounterBindings,createInitialJourneyEncounterState,beginJourneyEncounter,advanceJourneyEncounterState,isJourneyEncounterTerminal,journeyEncounterNeedsUpdate} from './journey-encounter-state.mjs';
import {createInitialPlayerResources,consumePlayerFood} from './player-resource-state.mjs';
import {BIKE_POCKET_RULE_SCHEMA,BIKE_POCKET_FIXTURE,BIKE_POCKET_OBJECT_ID,createInitialBikePocketState,bikeAtPocketSite,canEnterBikePocket,canReturnToBike,canUseJourneyFood,canAdvanceBikePocketStory,advanceBikePocketStory,activeJourneyEncounter,journeyInScope,assertBikePocketProgression,summarizeBikePocket} from './bike-pocket-state.mjs';

import {createCoreTaskLedger,reduceCoreTaskLedger,summarizeCoreTaskLedger} from './core-task-ledger.mjs';

import {STORY_RELEASE_FIXTURE,assertStoryReleaseBindings,assertStoryReleaseCatalog,createInitialStoryReleaseState,summarizeStoryRelease} from './story-release-state.mjs';

import {REGIONAL_STORY_RULE_SCHEMA,REGIONAL_STORY_PHASE,assertRegionalData,createInitialRegionalStoryState,assertRegionalStoryState,assertRegionalPlacements,regionalRecoverySourceAt,getRegionalStoryInteractions,getRegionalStoryContent,advanceRegionalStory,summarizeRegionalStory} from './regional-story-state.mjs';

import {LANE_TRIAL_RULE_SCHEMA,LANE_TRIAL_PHASE,LANE_TRIAL_INTERACTION_PAYLOADS} from './imperial-lane-trial-content.mjs';
import {laneTrialCatalog,assertLaneTrialCatalog,createInitialLaneTrialState,assertLaneTrialPayload,assertLaneTrialPresentationState,getLaneTrialInteractions,recordLaneTrialAction,summarizeLaneTrial} from './imperial-lane-trial-state.mjs';

import {getImperialLaneTrialInteractions,assertImperialLaneTrialCapacity} from './imperial-course-capacity.mjs';
import {BIKE_NAVIGATION_BINDINGS,createInitialBikeNavigation,assertBikeNavigation,NAVIGATION_JOURNAL_LIMIT} from './long-route-profile.mjs';
import {IMPERIAL_RULE_SCHEMA,IMPERIAL_PHASE,IMPERIAL_INTERACTION_PAYLOADS} from './imperial-story-content.mjs';
import {createInitialImperialStoryState,assertImperialStoryState,assertImperialPlacements,assertImperialContact,getImperialStoryInteractions,getImperialStoryContent,advanceImperialStory,recordImperialTravelAction,summarizeImperialStory} from './imperial-story-state.mjs';

import {RETURN_WORKS_RULE_SCHEMA,RETURN_WORKS_PHASE,RETURN_WORKS_INTERACTION_PAYLOADS} from './return-works-content.mjs';
import {assertReturnWorksBindings,createInitialReturnWorksState,assertReturnWorksState,assertReturnWorksPlacements,assertReturnWorksContact,getReturnWorksInteractions,getReturnWorksContent,advanceReturnWorks,advanceReturnWorksCycle,summarizeReturnWorks} from './return-works-state.mjs';
import {assertCampaignPresentationState} from './firsthand-validation.mjs';
import {FINAL_RELEASE_RULE_SCHEMA,FINAL_RELEASE_PHASE,FINAL_RELEASE_INTERACTION_PAYLOADS} from './final-release-content.mjs';
import {assertFinalReleaseCatalog,createInitialFinalReleaseState,advanceFinalRelease,getFinalReleaseInteractions,getFinalReleaseContent,summarizeFinalRelease,finalReleaseTravelEvidence} from './final-release-state.mjs';
import {assertFinalReleaseRouteContact} from './final-release-route-data.mjs';
import {RETURN_REPAIR_RULE_SCHEMA,RETURN_REPAIR_PHASE,RETURN_REPAIR_INTERACTION_PAYLOADS} from './return-repair-content.mjs';
import {assertReturnRepairBindings,createInitialReturnRepairState,getReturnRepairInteractions,getReturnRepairContent,advanceReturnRepair,advanceReturnRepairCycle,advanceReturnRepairDiagnosticCycle,recordReturnRepairDiagnostic,returnRepairTravelEvidence,enrichReturnRepairDiagnosticContent,getReturnRepairDiagnosticContent,summarizeReturnRepair} from './return-repair-state.mjs';
import {SERVICE_ROUTE_RULE_SCHEMA,SERVICE_ROUTE_PHASE,SERVICE_ROUTE_INTERACTION_PAYLOADS} from './service-route-content.mjs';
import {assertServiceRouteBindings,createInitialServiceRouteState,assertServiceRouteState,assertServiceRoutePlacements,assertServiceRouteContact,getServiceRouteInteractions,getServiceRouteContent,advanceServiceRoute,summarizeServiceRoute,serviceRouteTravelEvidence} from './service-route-state.mjs';

const OWNER=Object.freeze({seatId:'long-route-experiment-seat',accountId:'offline-long-route-experiment',operatorId:'local-long-route-input',executionHostId:'local-long-route-host'});
const LIMIT=NAVIGATION_JOURNAL_LIMIT; // Bounded experiment journal, not a world, time or story limit.
const RULE_SCHEMA=FINAL_RELEASE_RULE_SCHEMA;
const REPLAY_SCHEMA='hollow-soul-maintenance-replay.v1';
const ENVELOPE=['protocolId','protocolVersion','actionId','matchId','expectedRevision','rulesetId','rulesetVersion','accountId','characterId','seatId','operatorId','executionHostId','type','payload','logicalTime'];
const RULE_KEYS=['schema','bindingHash','bodies','travel','mode','resource','parkedAnchor','episodeSerial','activeEpisode','packetLedger','storyProgressionUnits','combat','encounter','pocketEncounter','playerResources','pocket','coreTasks','storyRelease','storyEvidence','regionalStory','laneTrial','imperialStory','bikeNavigation','returnWorks','serviceRoute','returnRepair','finalRelease','campaign','sampleFixture','shelterBrace','testSled','publicInlet','transferPreparation','waterlineSurvey','waterlineWork','loadedCycle','maintenanceBars'];
const INTERACTIONS={LOWER_MAINTENANCE_BAR:['objectId'],...Object.fromEntries(Object.keys(cycleLabels).map(type=>[type,[]])),...Object.fromEntries(DOCKET_TYPES.map(type=>[type,['caseId']])),...Object.fromEntries(surveyActions.map(type=>[type,[]])),...Object.fromEntries(handlingActions.map(type=>[type,[]])),...Object.fromEntries(INLET_ACTIONS.map(type=>[type,[]])),...Object.fromEntries(SLED_ACTIONS.map(type=>[type,[]])),...Object.fromEntries(BRACE_ACTIONS.map(type=>[type,[]])),...Object.fromEntries(SAMPLE_ACTIONS.map(type=>[type,[]])),CAMPAIGN_INTERACT:['interactionId'],DISMOUNT:['bikeId'],COLLECT_PACKET:['episodeId','sourceId'],RESTORE_BIKE:['episodeId','packetId','bikeId'],MOUNT:['bikeId'],BEGIN_ENCOUNTER:['encounterId'],USE_FOOD:['foodId'],INTERRUPT_FEED:['machineId'],STABILIZE_REGULATOR:['machineId'],RELEASE_GATE:['machineId'],ENTER_BIKE_POCKET:['siteId'],RETURN_TO_BIKE:['siteId'],STORY_INTERACT:['interactionId'],...LANE_TRIAL_INTERACTION_PAYLOADS,...IMPERIAL_INTERACTION_PAYLOADS,...RETURN_WORKS_INTERACTION_PAYLOADS,...SERVICE_ROUTE_INTERACTION_PAYLOADS,...RETURN_REPAIR_INTERACTION_PAYLOADS,...FINAL_RELEASE_INTERACTION_PAYLOADS};
const plugins=new Map();
const fail=code=>{throw Error(code);};
const need=(condition,code)=>{if(!condition)fail(code);};
const copy=value=>structuredClone(value);
const strict=(value,keys,code)=>{
  need(value&&typeof value==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(value))&&Reflect.ownKeys(value).length===keys.length,code);
  need(Object.keys(value).sort().join(',')===[...keys].sort().join(','),code);
  for(const key of keys){const d=Object.getOwnPropertyDescriptor(value,key);need(d?.enumerable&&Object.hasOwn(d,'value'),code);}
};
// Raw constructor bindings also contain fractional FP32 values and trusted
// executable adapters. Walk their data descriptors without invoking accessors.
function assertInputData(value,ancestors=new WeakSet()){
 if(value===null||['string','boolean','function','undefined'].includes(typeof value))return;
 if(typeof value==='number'){need(Number.isFinite(value),'REGIONAL_INPUT_NUMBER');return;}
 need(typeof value==='object'&&!ancestors.has(value),'REGIONAL_INPUT_DATA');
 need(Array.isArray(value)?Object.getPrototypeOf(value)===Array.prototype:[Object.prototype,null].includes(Object.getPrototypeOf(value)),'REGIONAL_INPUT_PROTOTYPE');
 ancestors.add(value);for(const key of Reflect.ownKeys(value)){need(typeof key==='string','REGIONAL_INPUT_KEY');const d=Object.getOwnPropertyDescriptor(value,key);need(d&&Object.hasOwn(d,'value')&&(d.enumerable||(Array.isArray(value)&&key==='length')),'REGIONAL_INPUT_ACCESSOR');assertInputData(d.value,ancestors);}ancestors.delete(value);
}
const same=(a,b)=>canonicalJson(a)===canonicalJson(b);
const unit=(value,code='RECOVERY_RESOURCE_UNITS')=>{need(Number.isSafeInteger(value)&&value>=0,code);return value;};
const id=value=>typeof value==='string'&&value.length>0;
const metadata=({positionBits,...rest})=>rest;
const episodeId=ordinal=>'recovery-episode-'+ordinal;
const packetId=ordinal=>'recovery-packet-'+ordinal;
const sourceHashes=Object.fromEntries(['maintenance-session.mjs','../../engine-game/campaign/sever/native-bars.mjs','../../engine-game/campaign/sever/multi-room-data.mjs','../../engine-game/campaign/transfer/recoverable-cycle.mjs','../../engine-game/campaign/transfer/handling.mjs','../../engine-game/campaign/transfer/native-transfer-v23.mjs','../../engine-game/campaign/transfer/native-receiver-v22.mjs','../../engine-game/campaign/docket/chapter.mjs','../../engine-game/campaign/docket/native.mjs','../../engine-game/campaign/waterline-survey.mjs','../../engine-game/campaign/transfer/preparation.mjs','../../engine-game/campaign/transfer/source-transfer-geometry-v22.mjs','../../engine-game/campaign/public-inlet/native-inlet.mjs','../../engine-game/campaign/public-inlet/preparation-fixtures.mjs','../../engine-game/campaign/test-floor/content.mjs','../../engine-game/campaign/test-floor/native-sled.mjs','../../engine-game/campaign/shelter-brace/native-state.mjs','firsthand-validation.mjs','../../engine-game/campaign/sample-fixture/data.mjs','../../engine-game/campaign/sample-fixture/native-state.mjs','../../engine-game/campaign/sample-fixture/native-consequence.mjs','../../engine-game/campaign/sample-fixture/integration.mjs','../../engine-game/campaign/catalog.mjs','../../engine-game/campaign/firsthand-candidate-validation.mjs','../../engine-game/campaign/firsthand-bindings.mjs','../../engine-game/campaign/firsthand-progression.mjs','../../engine-game/campaign/firsthand-dialogue.mjs','../../engine-game/campaign/geometry.mjs','../../engine-game/campaign/data/geometry.mjs','../../engine-game/campaign/data/firsthand-extension.mjs','../../engine-game/campaign/data/firsthand-binding.mjs','long-route-local-runtime.mjs','long-route-profile.mjs','long-route-session.mjs','example-long-route-bindings.mjs','final-release-session.mjs','final-release-state.mjs','final-release-content.mjs','final-release-validation.mjs','example-final-release-bindings.mjs','final-release-route-data.mjs','final-release-route-map.mjs','example-final-release-route-bindings.mjs','return-repair-data.mjs','return-repair-contact.mjs','return-repair-session.mjs','return-repair-state.mjs','return-repair-content.mjs','return-repair-validation.mjs','example-return-repair-bindings.mjs','service-route-session.mjs','service-route-state.mjs','service-route-content.mjs','service-route-validation.mjs','example-service-route-bindings.mjs','example-service-route-route-bindings.mjs','service-route-map.mjs','service-route-data.mjs','return-works-session.mjs','return-works-state.mjs','return-works-content.mjs','return-works-validation.mjs','example-return-works-bindings.mjs','example-return-works-route-bindings.mjs','return-works-route-data.mjs','return-works-route-map.mjs','shared-navigation-profile.mjs','imperial-lane-trial-state.mjs','imperial-lane-trial-content.mjs','imperial-course-capacity.mjs','imperial-session.mjs','imperial-story-state.mjs','imperial-story-content.mjs','imperial-validation.mjs','example-imperial-bindings.mjs','example-imperial-route-bindings.mjs','imperial-route-map.mjs','imperial-route-data.mjs','lane-trial-session.mjs','lane-trial-state.mjs','lane-trial-content.mjs','example-lane-trial-bindings.mjs','regional-story-session.mjs','regional-story-state.mjs','regional-story-content.mjs','example-regional-story-bindings.mjs','example-starter-route-bindings.mjs','starter-route-map.mjs','starter-route-data.mjs','bike-pocket-session.mjs','bike-pocket-state.mjs','example-bike-pocket-bindings.mjs','journey-encounter-state.mjs','player-resource-state.mjs','story-release-session.mjs','story-release-state.mjs','example-story-release-bindings.mjs','example-travel-bindings.mjs','example-profile.mjs','example-recovery-bindings.mjs','example-recovery-approach-bindings.mjs','example-combat-bindings.mjs','soul-progress-session.mjs','soul-progress-state.mjs','core-task-ledger.mjs','example-soul-progress-bindings.mjs','defense-session.mjs','defense-state.mjs','encounter-state.mjs','encounter-contact.mjs','example-defense-bindings.mjs','example-encounter-bindings.mjs','combat-session.mjs','combat-state.mjs','recovery-session.mjs','travel-contact.mjs','fp32-wire.mjs','motion.mjs','map-boundaries.mjs','../../engine-game/map-design/compile-local-map.mjs','../../engine-game/map-design/compile-local-boundaries.mjs',...['runtime/local-runtime.js','rules/reduce.js','rules/registry.js','rules/assert-invariants.js','state/canonical-json.js','state/hash-state.js','state/create-match-state.js','state/freeze.js','protocol/constants.js','protocol/validate-envelope.js','protocol/errors.js'].map(p=>'../../engine-game/vendor/authority/'+p)].map(name=>[name,createHash('sha256').update(readFileSync(new URL(name,import.meta.url))).digest('hex')]));

function getPlugin(initialBodies,bindings){
  need(bindings&&typeof bindings==='object','EXPLICIT_RECOVERY_BINDINGS_REQUIRED');
  canonicalJson(bindings.descriptor);canonicalJson(bindings.starterInitial);need(['A','B'].includes(bindings.starterInitial.startProfile)&&bindings.starterInitial.mode==='on-foot','REGIONAL_INITIAL_PROFILE');assertCombatBindings(bindings.combat);canonicalJson(bindings.combat);const combatBindings=copy(bindings.combat);need(same(combatBindings,COMBAT_FIXTURE),'LANE_TRIAL_COMBAT_BINDINGS');
  strict(bindings.resources,['initialUnits','capacityUnits','restoreUnits'],'EXPLICIT_RECOVERY_RESOURCE_BINDINGS');
  const resources=copy(bindings.resources);Object.values(resources).forEach(value=>unit(value));
  need(resources.capacityUnits>0&&resources.restoreUnits>0&&resources.initialUnits<=resources.capacityUnits&&resources.restoreUnits<=resources.capacityUnits,'RECOVERY_RESOURCE_CAPACITY');
  strict(bindings.source,['id','objectId'],'EXPLICIT_RECOVERY_SOURCE');
  const source=copy(bindings.source);need(id(source.id)&&id(source.objectId),'EXPLICIT_RECOVERY_SOURCE');
  need(Array.isArray(bindings.contactIds)&&bindings.contactIds.every(id)&&new Set(bindings.contactIds).size===bindings.contactIds.length,'EXPLICIT_RECOVERY_CONTACTS');
  const contactIds=[...bindings.contactIds];
  const hookNames=['costForAcceptedMove','actorDeltaForBikeMove','isDocked','isAtSource'];
  for(const name of hookNames)need(typeof bindings[name]==='function','EXPLICIT_RECOVERY_BINDINGS_REQUIRED');
  const hooks=Object.fromEntries(hookNames.map(name=>[name,bindings[name]])),actors={},initialTravel={},references=hookNames.map(name=>hooks[name]);
  strict(initialBodies,['avatar','bike'],'RECOVERY_BODIES');
  need(initialBodies.avatar.id!==initialBodies.bike.id&&initialBodies.avatar.universeId!==initialBodies.bike.universeId&&initialBodies.avatar.numericProfileId!==initialBodies.bike.numericProfileId,'RECOVERY_INDEPENDENT_IDENTITIES');
  for(const role of ['avatar','bike']){
    const input=bindings[role],travel=input?.travel,numeric=input?.numeric;
    need(numeric&&id(numeric.id)&&typeof numeric.roundNearestSubsubpixel==='function'&&numeric.id===initialBodies[role].numericProfileId,'RECOVERY_NUMERIC_PROFILE');
    need(travel&&id(travel.initialObjectId)&&Array.isArray(travel.storyEvidence)&&travel.storyEvidence.length===0&&travel.adapter,'EXPLICIT_RECOVERY_TRAVEL_BINDINGS');
    const adapter={};for(const name of ['move','handoff','assertObjectId','assertPlacement']){need(typeof travel.adapter[name]==='function','EXPLICIT_RECOVERY_TRAVEL_BINDINGS');adapter[name]=travel.adapter[name];references.push(adapter[name]);}
    actors[role]={numeric:{id:numeric.id,roundNearestSubsubpixel:numeric.roundNearestSubsubpixel},adapter,metadata:metadata(initialBodies[role])};references.push(numeric.roundNearestSubsubpixel);
    initialTravel[role]={objectId:travel.initialObjectId,storyEvidence:[]};
  }
  assertJourneyEncounterBindings(bindings.encounter,initialBodies.avatar,initialBodies.bike);canonicalJson(bindings.encounter);
  assertFoodBindings(bindings.food);const foodBindings=copy(bindings.food);
  strict(bindings.laneTrial,['schema','startProfile','soulRole'],'LANE_TRIAL_BINDINGS');need(bindings.laneTrial.schema==='unselected-lane-trial-bindings.v1'&&bindings.laneTrial.startProfile===bindings.starterInitial.startProfile,'LANE_TRIAL_BINDINGS');
  strict(bindings.imperialStory,['schema','workApproach'],'IMPERIAL_BINDINGS');need(bindings.imperialStory.schema==='unselected-imperial-bindings.v1'&&['dispatch','recovery'].includes(bindings.imperialStory.workApproach),'IMPERIAL_BINDINGS');
  assertReturnRepairBindings(bindings.returnRepair);const returnRepairNumeric={id:bindings.returnRepair.numeric.id,roundNearestSubsubpixel:bindings.returnRepair.numeric.roundNearestSubsubpixel};references.push(returnRepairNumeric.roundNearestSubsubpixel);
  assertServiceRouteBindings(bindings.serviceRoute);references.push(bindings.serviceRoute.numeric.roundNearestSubsubpixel);assertReturnWorksBindings(bindings.returnWorks);const returnWorksNumeric={id:bindings.returnWorks.numeric.id,roundNearestSubsubpixel:bindings.returnWorks.numeric.roundNearestSubsubpixel};references.push(returnWorksNumeric.roundNearestSubsubpixel);
  const workApproach=bindings.imperialStory.workApproach,soulRole=bindings.laneTrial.soulRole,startProfile=bindings.starterInitial.startProfile;assertCampaignCatalog(bindings.coreTasks,soulRole);assertStoryReleaseBindings(bindings.storyRelease);const catalog=copy(createCoreTaskLedger(bindings.coreTasks).catalog);
  need(same(catalog.taskIDs,['eating','story','racing'])&&catalog.storyTaskID==='story'&&same(catalog.storyMilestones,campaignCatalog(soulRole).storyMilestones),'SOUL_PROGRESS_CATALOG_SCOPE');
  need(catalog.actors.some(a=>a.actorID===initialBodies.avatar.id)&&catalog.actors.every(a=>[initialBodies.avatar.id,'unplayed-counterpart'].includes(a.actorID)),'SOUL_PROGRESS_CATALOG_ACTORS');
  need(same(bindings.pocket,BIKE_POCKET_FIXTURE)&&typeof bindings.pocketContext==='function','BIKE_POCKET_BINDINGS');
  const pocketContext=bindings.pocketContext;references.push(pocketContext);
  const encounterBindings=copy(bindings.encounter),opponent=bindings.opponent;
  need(opponent?.numeric?.id===encounterBindings.opponentBody.numericProfileId&&typeof opponent.numeric.roundNearestSubsubpixel==='function','ENCOUNTER_OPPONENT_NUMERIC_PROFILE');
  need(opponent.travel?.initialObjectId===encounterBindings.objectId&&same(opponent.travel.storyEvidence,[])&&typeof opponent.travel.adapter?.assertPlacement==='function'&&typeof opponent.travel.adapter?.move==='function','SOUL_PROGRESS_OPPONENT_TRAVEL_BINDING');
  const assertOpponentPlacement=opponent.travel.adapter.assertPlacement,moveOpponent=opponent.travel.adapter.move;
  const opponentNumeric={id:opponent.numeric.id,roundNearestSubsubpixel:opponent.numeric.roundNearestSubsubpixel};
  references.push(opponent.numeric.roundNearestSubsubpixel,assertOpponentPlacement,moveOpponent);
  assertOpponentPlacement(decodeLocalBody(encounterBindings.opponentBody),{objectId:encounterBindings.objectId,storyEvidence:[]});
  need(same(combatBindings.clipDurationUpdates,[12,12]),'ENCOUNTER_COMBAT_CLIP_FIXTURE');
  const descriptor=copy(bindings.descriptor),bundleHash=hashValue({returnRepairBindings:{schema:bindings.returnRepair.schema,numericProfileId:returnRepairNumeric.id},sourceHashes,descriptor,initialBodies,initialTravel,resources,source,contactIds,combatBindings,encounterBindings,foodBindings,pocketBindings:bindings.pocket,catalog,storyReleaseBindings:bindings.storyRelease,laneTrialBindings:bindings.laneTrial,imperialStoryBindings:bindings.imperialStory,serviceRouteBindings:{schema:bindings.serviceRoute.schema,siteId:bindings.serviceRoute.siteId,capabilityToken:bindings.serviceRoute.capabilityToken,guideBody:bindings.serviceRoute.guideBody,numericProfileId:bindings.serviceRoute.numeric.id},returnWorksBindings:{schema:bindings.returnWorks.schema,pieceBody:bindings.returnWorks.pieceBody,numericProfileId:returnWorksNumeric.id}});
  const rulesetId='hollow-soul.maintenance.'+bundleHash.slice(7),version='0.1.0';
  const cached=plugins.get(rulesetId);
  if(cached){need(references.every((fn,i)=>fn===cached.references[i]),'RECOVERY_BINDING_INSTANCE_CONFLICT');return cached.plugin;}
  const decoded=rules=>({avatar:decodeLocalBody(rules.bodies.avatar),bike:decodeLocalBody(rules.bodies.bike)});
  const boolean=(name,args)=>{const result=hooks[name](copy(args));need(typeof result==='boolean','RECOVERY_BINDING_BOOLEAN');return result;};
  const docked=rules=>rules.travel.avatar.objectId===rules.travel.bike.objectId&&boolean('isDocked',{...decoded(rules),travel:copy(rules.travel)});
  const atSource=rules=>rules.travel.avatar.objectId===source.objectId&&boolean('isAtSource',{avatar:decodeLocalBody(rules.bodies.avatar),travel:rules.travel.avatar,source});
  // World gate evidence never rewrites a parked body's captured travel anchor.
  const effectiveTravel=(rules,role)=>({...copy(rules.travel[role]),storyEvidence:[...finalReleaseTravelEvidence(rules,role),...rules.campaign.tokens]});
  const anchor=rules=>({body:copy(rules.bodies.bike),travel:copy(rules.travel.bike)});
  function startEpisode(rules){
    need(rules.activeEpisode===null&&rules.episodeSerial<Number.MAX_SAFE_INTEGER,'RECOVERY_EPISODE_ORDER');
    const ordinal=++rules.episodeSerial;
    rules.activeEpisode={id:episodeId(ordinal),ordinal,targetBikeId:initialBodies.bike.id,status:'needs-packet',packetId:null};
    rules.parkedAnchor=anchor(rules);
  }
  function initialRules(){
    const rules={schema:RULE_SCHEMA,bindingHash:bundleHash,bodies:copy(initialBodies),travel:copy(initialTravel),mode:'on-foot',resource:{units:resources.initialUnits,capacityUnits:resources.capacityUnits},parkedAnchor:copy(bindings.starterInitial.parkedAnchor),episodeSerial:0,activeEpisode:null,packetLedger:[],storyProgressionUnits:0,combat:createInitialCombatState(),encounter:createInitialJourneyEncounterState(encounterBindings),pocketEncounter:null,playerResources:createInitialPlayerResources(initialBodies.avatar.id),pocket:createInitialBikePocketState(),coreTasks:createCoreTaskLedger(catalog),storyRelease:createInitialStoryReleaseState(),storyEvidence:[],regionalStory:createInitialRegionalStoryState(startProfile),laneTrial:createInitialLaneTrialState(startProfile),imperialStory:createInitialImperialStoryState(workApproach,initialBodies.avatar.id),bikeNavigation:createInitialBikeNavigation(),returnWorks:createInitialReturnWorksState(initialBodies.avatar.id),serviceRoute:createInitialServiceRouteState(initialBodies.avatar.id),returnRepair:createInitialReturnRepairState(initialBodies.avatar.id),finalRelease:createInitialFinalReleaseState(),campaign:campaign.createInitialCampaignState(),maintenanceBars:initialNativeBars(),loadedCycle:[],waterlineWork:initialWaterlineWork(),waterlineSurvey:[],transferPreparation:initialTransferPreparation(),publicInlet:initialNativeInlet(),testSled:initialNativeSled(),shelterBrace:initialNativeBrace(),sampleFixture:initialNativeSample()};
    if(resources.initialUnits===0)startEpisode(rules);return rules;
  }
  const inside=r=>r.pocket.phase==='inside';
  const contextFor=r=>{need(r.pocket.entry!==null,'BIKE_POCKET_CONTEXT_REQUIRED');return pocketContext({avatarBody:copy(r.pocket.entry.avatarBody),originBits:copy(r.pocket.entry.originBits)});};
  const combatInScope=r=>inside(r)||combatBindings.objectIds.includes(r.travel.avatar.objectId);
  const currentBindings=r=>inside(r)?contextFor(r).encounter:encounterBindings;
  const actorAdapter=(r,role)=>role==='avatar'&&inside(r)?contextFor(r).avatarAdapter:actors[role].adapter;
  const needsUpdate=r=>journeyEncounterNeedsUpdate(activeJourneyEncounter(r),r.combat,journeyInScope(r));
  function assertInvariants(state){
    assertRegionalData(state);assertBaseInvariants(state);const r=state.rules;strict(r,RULE_KEYS,'RECOVERY_RULES');
    need(r.schema===RULE_SCHEMA&&r.bindingHash===bundleHash,'RECOVERY_BINDING_HASH');strict(r.bodies,['avatar','bike'],'RECOVERY_BODIES');strict(r.travel,['avatar','bike'],'RECOVERY_TRAVEL');
    for(const role of ['avatar','bike']){
      const body=decodeLocalBody(r.bodies[role]);need(same(metadata(r.bodies[role]),actors[role].metadata),'RECOVERY_BODY_IDENTITY');
      strict(r.travel[role],['objectId','storyEvidence'],'RECOVERY_TRAVEL_STATE');need(same(r.travel[role].storyEvidence,[]),'RECOVERY_STORY_EVIDENCE');
      actorAdapter(r,role).assertPlacement(body,effectiveTravel(r,role));
    }
    need(['riding','on-foot'].includes(r.mode),'RECOVERY_MODE');strict(r.resource,['units','capacityUnits'],'RECOVERY_RESOURCE');
    unit(r.resource.units);need(r.resource.capacityUnits===resources.capacityUnits&&r.resource.units<=resources.capacityUnits,'RECOVERY_RESOURCE_CAPACITY');
    assertCombatState(r.combat,combatBindings);assertBikeNavigation(r.bikeNavigation);
    const {shelterBrace, testSled, publicInlet, transferPreparation, waterlineSurvey, waterlineWork, loadedCycle, maintenanceBars, ...reservoirRules} = r;
    validateDocket(r,state);
    assertSurvey(r,state);
    validateHandling(r,state.logicalTime);
    validateCycle(r,state);
    assertNativeBars(r);
    for (const entry of maintenanceBars.records) {
      need(entry.sequence<=state.logicalTime && (entry.sequence!==state.logicalTime || entry.actionID===state.lastActionId),'BAR_ACTION_CAUSE');
    }
    for (const role of ['avatar','bike']) {
      const objectId=r.travel[role].objectId;
      if (maintenanceBars.closed[objectId]) assertNativeBarPlacement(r,{role,objectId,body:r.bodies[role]});
    }
    for(const entry of transferPreparation.records){
      need(entry.actorID===r.bodies.avatar.id && entry.sequence<=state.logicalTime,'TRANSFER_ACTOR_SEQUENCE');
      if(entry.sequence===state.logicalTime) need(entry.actionID===state.lastActionId,'TRANSFER_ACTION_CAUSE');
    }
    assertNativeInlet(r);
    for (const entry of publicInlet.records) {
      need(entry.sequence <= state.logicalTime, 'INLET_FUTURE_ACTION');
      if (entry.sequence === state.logicalTime) need(entry.actionID === state.lastActionId, 'INLET_ACTION_CAUSE');
    }
    assertNativeSled(r);
    for(const record of r.campaign.dialogueReceipts.filter(item=>item.interactionId==='VERIFY_PRESERVE_CIRCUIT')){
      need(testSled.records.some(check=>check.type==='VERIFY_SLED'&&check.actorID===record.actorID&&check.sequence<record.sequence),'PRESERVE_EARLIER_SLED_REQUIRED');
    }
    assertCampaignPresentationState({...state, rules:reservoirRules},soulRole,startProfile,workApproach);
    assertNativeBrace(shelterBrace,r.bodies.avatar.id);
    for(const record of r.campaign.records.filter(item=>item.interactionId==='SECURE_SHELTER_RETURN')){
      need(shelterBrace.records.some(pin=>pin.type==='PIN_SHELTER_BRACE'&&pin.actorID===record.actorID&&pin.sequence<record.sequence),'SHELTER_PIN_REQUIRED');
    }assertRegionalStoryState(r,{logicalTime:state.logicalTime,lastActionId:state.lastActionId});assertRegionalPlacements(r);
    if(activeJourneyEncounter(r).defense.held)need(journeyInScope(r)&&!isCombatActive(r.combat),'JOURNEY_GUARD_SCOPE');
    if(r.pocketEncounter!==null){const pc=contextFor(r);pc.opponent.travel.adapter.assertPlacement(decodeLocalBody(r.pocketEncounter.opponent.body),{objectId:BIKE_POCKET_OBJECT_ID,storyEvidence:[]});
      // Revalidate the pre-entry destination using the original world binding.
      actors.avatar.adapter.assertPlacement(decodeLocalBody(r.pocket.entry.returnAnchor),{...copy(r.pocket.entry.travel.avatar),storyEvidence:copy(r.storyEvidence)});}
    assertOpponentPlacement(decodeLocalBody(r.encounter.opponent.body),{objectId:r.encounter.objectId,storyEvidence:[]});
    if(isCombatActive(r.combat))need(r.mode==='on-foot'&&combatInScope(r),'COMBAT_ACTIVE_SCOPE');
    unit(r.episodeSerial,'RECOVERY_EPISODE_ORDER');unit(r.storyProgressionUnits,'RECOVERY_STORY_COUNTER');
    need(Array.isArray(r.packetLedger),'RECOVERY_PACKET_LEDGER');let consumed=0,carried=0;
    for(let i=0;i<r.packetLedger.length;i++){
      const p=r.packetLedger[i],ordinal=i+1;strict(p,['id','episodeId','ordinal','targetBikeId','sourceId','restoreUnits','status'],'RECOVERY_PACKET_RECORD');
      need(p.id===packetId(ordinal)&&p.episodeId===episodeId(ordinal)&&p.ordinal===ordinal&&p.targetBikeId===initialBodies.bike.id&&[source.id,'UNSELECTED-'+bindings.starterInitial.startProfile+'2-support-packet-source'].includes(p.sourceId)&&p.restoreUnits===resources.restoreUnits,'RECOVERY_PACKET_IDENTITY');
      need(['carried','consumed'].includes(p.status),'RECOVERY_PACKET_STATUS');if(p.status==='consumed'){need(carried===0,'RECOVERY_PACKET_ORDER');consumed++;}else carried++;
    }
    need(consumed===r.storyProgressionUnits&&carried<=1,'RECOVERY_STORY_COUNTER');
    if(r.activeEpisode!==null){
      const e=r.activeEpisode;strict(e,['id','ordinal','targetBikeId','status','packetId'],'RECOVERY_EPISODE');
      need(e.ordinal===r.episodeSerial&&e.id===episodeId(r.episodeSerial)&&e.targetBikeId===initialBodies.bike.id&&r.episodeSerial===consumed+1&&r.resource.units===0,'RECOVERY_EPISODE_IDENTITY');
      if(e.status==='needs-packet')need(e.packetId===null&&carried===0&&r.packetLedger.length===consumed,'RECOVERY_EPISODE_PACKET');
      else need(e.status==='carrying'&&e.packetId===packetId(e.ordinal)&&carried===1&&r.packetLedger.length===r.episodeSerial,'RECOVERY_EPISODE_PACKET');
    }else need(r.episodeSerial===consumed&&carried===0&&r.resource.units>0,'RECOVERY_EPISODE_ORDER');
    if(r.mode==='on-foot'||r.activeEpisode!==null){
      strict(r.parkedAnchor,['body','travel'],'RECOVERY_PARKED_ANCHOR');need(same(r.parkedAnchor,anchor(r)),'RECOVERY_PARKED_BIKE_CHANGED');
    }else need(r.parkedAnchor===null,'RECOVERY_PARKED_ANCHOR');
    if(r.mode==='riding')need(docked(r),'RECOVERY_RIDING_NOT_DOCKED');
    need(state.seatOrder.length===1&&state.seatOrder[0]===OWNER.seatId&&state.activeSeatId===OWNER.seatId&&same(state.seats,{[OWNER.seatId]:OWNER})&&!state.zoneOrder.length&&!Object.keys(state.zones).length&&!Object.keys(state.cards).length&&state.phase===FINAL_RELEASE_PHASE&&state.lifecycle==='ACTIVE','RECOVERY_AUTHORITY_PROFILE');
  }
  function assertAction(state,action){
    for(const key of Object.keys(OWNER))need(action[key]===OWNER[key],'RECOVERY_OWNER_REQUIRED');
    need(action.characterId===initialBodies.avatar.id,'RECOVERY_AVATAR_OWNER_REQUIRED');need(action.logicalTime===state.logicalTime+1,'RECOVERY_ACTION_ORDER');
  }
  function corvinAvailable(r){
    return r.travel.avatar.objectId==='campaign:station' && campaign.getCampaignInteractions(r).some(i=>i.payload.interactionId==='SPEAK_CORVIN');
  }
  function availableInteractions(r){
    const bikeId=initialBodies.bike.id,result=[...(Object.hasOwn(r.maintenanceBars.closed,r.travel.avatar.objectId)?nativeBarOptions(r):[]),...cycleOptions(r),...docketOptions(r,corvinAvailable(r)),...surveyOptions(r),...(['campaign:regulator','campaign:dry-exit'].includes(r.travel.avatar.objectId)?handlingOptions(r):[]),...(r.travel.avatar.objectId==='campaign:reservoir'?nativeInletOptions(r):[]),...(r.travel.avatar.objectId==='campaign:test-gallery'?nativeSledOptions(r):[]),...reservoirSampleOptions(r),...(r.travel.avatar.objectId==='campaign:shelter-gallery'?nativeBraceOptions(r):[]),...campaign.getCampaignInteractions(r).filter(i=>(i.payload.interactionId!=='SECURE_SHELTER_RETURN'||hasOwnPinnedBrace(r))&&(i.payload.interactionId!=='VERIFY_PRESERVE_CIRCUIT'||r.testSled.verified)),...getRegionalStoryInteractions(r),...getImperialLaneTrialInteractions(r),...getImperialStoryInteractions(r),...getReturnWorksInteractions(r).filter(i=>i.type!=='INSPECT_RETURN_PIECE'||r.returnRepair.t1Placement==='tray'),...getServiceRouteInteractions(r).filter(i=>i.type!=='HOLD_RETURN_FEED'||r.returnRepair.phase!=='running'),...getReturnRepairInteractions(r),...getFinalReleaseInteractions(r)].map(({type,payload})=>({type,payload}));
    if(canEnterBikePocket(r))result.push({type:'ENTER_BIKE_POCKET',payload:{siteId:BIKE_POCKET_FIXTURE.siteId}});
    if(canReturnToBike(r))result.push({type:'RETURN_TO_BIKE',payload:{siteId:BIKE_POCKET_FIXTURE.siteId}});
    if(r.mode==='riding')return [...result,{type:'DISMOUNT',payload:{bikeId}}];
    if(canUseJourneyFood(r))result.push({type:'USE_FOOD',payload:{foodId:foodBindings.foodId}});
    if(inside(r)){if(r.pocketEncounter.phase==='ready'&&r.playerResources.hp>0&&!isCombatActive(r.combat))result.push({type:'BEGIN_ENCOUNTER',payload:{encounterId:r.pocketEncounter.id}});return result;}
    const e=r.activeEpisode;
    for(const step of STORY_RELEASE_FIXTURE.steps)if(canAdvanceBikePocketStory(r,step.type))result.push({type:step.type,payload:{machineId:STORY_RELEASE_FIXTURE.id}});
    if(journeyInScope(r)&&r.encounter.phase==='ready'&&r.playerResources.hp>0&&!isCombatActive(r.combat))result.push({type:'BEGIN_ENCOUNTER',payload:{encounterId:encounterBindings.id}});
    const pickupSource=regionalRecoverySourceAt(r);if(e?.status==='needs-packet'&&pickupSource)result.push({type:'COLLECT_PACKET',payload:{episodeId:e.id,sourceId:pickupSource.id}});
    if(e?.status==='carrying'&&docked(r))result.push({type:'RESTORE_BIKE',payload:{episodeId:e.id,packetId:e.packetId,bikeId}});
    if(r.resource.units>0&&docked(r))result.push({type:'MOUNT',payload:{bikeId}});
    return result.filter(option => {
      if (option.type === 'PICKUP_TRANSFER_COMPONENT') return !r.campaign.tokens.includes('FINAL_PRESERVE_COMMITTED');
      if (['VERIFY_PRESERVE_CIRCUIT','COMMIT_PRESERVE'].includes(option.payload.interactionId)) return r.transferPreparation.phase === 'regulator';
      return r.transferPreparation.phase !== 'carried' || !['MOUNT','ENTER_BIKE_POCKET','BEGIN_ENCOUNTER'].includes(option.type);
    });
  }
  function handoffFor(r,role,contactId){
    need(r.shelterBrace.phase!=='carried','BRACE_CARRY_STAYS_LOCAL');
    assertReservoirSampleHandoff(r);
    need(contactIds.includes(contactId),'RECOVERY_CONTACT_NOT_BOUND');const from=r.travel[role];
    const result=actors[role].adapter.handoff(decodeLocalBody(r.bodies[role]),{fromObjectId:from.objectId,contactId,storyEvidence:effectiveTravel(r,role).storyEvidence});
    strict(result,['objectId','contactId'],'RECOVERY_HANDOFF_RESULT');
    need(!result.objectId.startsWith('starter:'+(r.regionalStory.startProfile==='A'?'B':'A')),'REGIONAL_OTHER_START_DISABLED');
    if(r.regionalStory.firstDeparture===null&&result.objectId==='node:J0')need(r.mode==='riding'&&from.objectId==='starter:'+r.regionalStory.startProfile+'W','REGIONAL_OWN_BIKE_DEPARTURE_REQUIRED');
    assertImperialContact(r,role,contactId,result.objectId);assertReturnWorksContact(r,role,contactId,result.objectId);assertServiceRouteContact(r,role,contactId,result.objectId);// The inherited room guard must still check release and bike/source access,
    // but its legacy edge whitelist cannot name a new explicitly bound edge.
    const campaignEdge=CAMPAIGN_GEOMETRY_CONTACTS.find(c=>c.id===contactId);
    if(campaignEdge){need(campaignEdge.objects.includes(from.objectId)&&campaignEdge.objects.includes(result.objectId)&&from.objectId!==result.objectId,'CAMPAIGN_CONTACT_ENDPOINTS');assertFinalReleaseRouteContact(r,role,null,result.objectId);}
    else assertFinalReleaseRouteContact(r,role,contactId,result.objectId);
    if(r.maintenanceBars.closed[result.objectId]) assertNativeBarPlacement(r,{body:r.bodies[role],objectId:result.objectId,role});
    need(result.contactId===contactId&&result.objectId!==from.objectId,'RECOVERY_HANDOFF_RESULT');actors[role].adapter.assertObjectId(result.objectId);return result;
  }
  function availableContacts(r){
    if(inside(r)||isCombatActive(r.combat))return []; // Explicit containment fixture, not an original-game handoff claim.
    const role=r.mode==='riding'?'bike':'avatar',result=[];
    if(role==='bike'&&r.resource.units===0)return result;
    for(const contactId of contactIds){try{
      const target=handoffFor(r,role,contactId);
      if(role==='bike'){const other=handoffFor(r,'avatar',contactId);need(other.objectId===target.objectId,'RECOVERY_CARRY_CONTACT_MISMATCH');}
      result.push(target);
    }catch{/* An ineligible contact is not an available interaction. */}}
    return result;
  }
  const actions={
    NAVIGATION_UPDATE(state,action){
      assertAction(state,action);assertSoulProgressPayload(action.payload);
      if(state.rules.mode==='riding'){
        need(action.payload.attack===false&&action.payload.defend===false,'NAVIGATION_COMBAT_NOT_BOUND');
        const next=copy(state),r=next.rules;need(!action.payload.move||r.resource.units>0,'RECOVERY_BIKE_DEPLETED');
        const advanced=advanceCombatState(r.bikeNavigation,{heading:action.payload.heading,move:action.payload.move,attack:false},BIKE_NAVIGATION_BINDINGS);r.bikeNavigation=advanced.state;
        // The mounted actor faces through its OWN instance of the same component.
        // Its body is carried only by the bike's actually accepted displacement.
        r.combat=advanceCombatState(r.combat,{heading:action.payload.heading,move:false,attack:false},combatBindings).state;
        let chargedUnits=0,motion=null;
        if(advanced.delta!==null){const before=decodeLocalBody(r.bodies.bike),result=actors.bike.adapter.move(before,advanced.delta,{numeric:actors.bike.numeric,...effectiveTravel(r,'bike')});
          chargedUnits=unit(hooks.costForAcceptedMove(copy({before,after:result.state,acceptedDelta:{u:result.state.position.u-before.position.u,v:result.state.position.v-before.position.v}})));need(chargedUnits<=r.resource.units,'RECOVERY_INSUFFICIENT_RESOURCE');
          const actorDelta=hooks.actorDeltaForBikeMove(copy({bikeBefore:before,bikeAfter:result.state,avatar:decodeLocalBody(r.bodies.avatar)}));vectorToBits(actorDelta);
          const carried=actors.avatar.adapter.move(decodeLocalBody(r.bodies.avatar),actorDelta,{numeric:actors.avatar.numeric,...effectiveTravel(r,'avatar')});r.bodies.avatar=encodeLocalBody(carried.state);r.bodies.bike=encodeLocalBody(result.state);need(docked(r),'RECOVERY_CARRY_NOT_DOCKED');r.resource.units-=chargedUnits;if(r.resource.units===0)startEpisode(r);
          if(r.pocket.phase==='unentered'&&bikeAtPocketSite(r)&&r.resource.units>0&&(result.state.position.u!==before.position.u||result.state.position.v!==before.position.v))r.pocket.arrival={actionID:action.actionId,sequence:action.logicalTime,avatarPositionBits:copy(r.bodies.avatar.positionBits),bikePositionBits:copy(r.bodies.bike.positionBits)};
          motion={kind:result.receipt.kind,hitAxes:result.receipt.hitAxes??[],staticObjectId:result.receipt.staticObjectId??null};
        }
        return {state:next,events:[{type:'EXPERIMENT_SHARED_NAVIGATION_ACCEPTED',role:'bike',positionBits:copy(r.bodies.bike.positionBits),yawBits:r.bikeNavigation.yawBits,forwardAdmitted:advanced.forwardAdmitted,motion,chargedUnits,remainingUnits:r.resource.units}]};
      }
      need(state.rules.mode==='on-foot','COMBAT_ON_FOOT_REQUIRED');
      if(!combatInScope(state.rules))need(action.payload.attack===false&&action.payload.defend===false,'NAVIGATION_COMBAT_NOT_BOUND');
      const next=copy(state),r=next.rules,previousCombat=copy(r.combat),current=activeJourneyEncounter(r),inScope=journeyInScope(r);
      const blocked=inScope&&(isJourneyEncounterTerminal(current)||current.phase==='retreating')&&action.payload.attack;
      const {defend,...combatPayload}=action.payload,guard=inScope&&current.phase==='active'&&defend&&!isCombatActive(previousCombat);
      const advanced=advanceCombatState(r.combat,{...combatPayload,move:guard?false:combatPayload.move,attack:blocked||guard?false:combatPayload.attack},combatBindings);
      r.combat=advanced.state;let motion=null;
      if(advanced.delta!==null){const result=actorAdapter(r,'avatar').move(decodeLocalBody(r.bodies.avatar),advanced.delta,{numeric:actors.avatar.numeric,...effectiveTravel(r,'avatar')});r.bodies.avatar=encodeLocalBody(result.state);motion={kind:result.receipt.kind,hitAxes:result.receipt.hitAxes??[],staticObjectId:result.receipt.staticObjectId??null};}
      const pc=inside(r)?contextFor(r):null,b=currentBindings(r),op=pc?.opponent,opMove=op?.travel.adapter.move??moveOpponent,opAssert=op?.travel.adapter.assertPlacement??assertOpponentPlacement,opNumeric=op?.numeric??opponentNumeric;
      const advancedEncounter=advanceJourneyEncounterState(current,{previousCombat,advanced,avatar:decodeLocalBody(r.bodies.avatar),inScope,defend,resources:r.playerResources,cause:{actionID:action.actionId,sequence:action.logicalTime,actorID:action.characterId},moveOpponent:(body,delta)=>{const result=opMove(copy(body),copy(delta),{numeric:opNumeric,objectId:b.objectId,storyEvidence:[]});opAssert(result.state,{objectId:b.objectId,storyEvidence:[]});return result;}},b);
      if(inside(r))r.pocketEncounter=advancedEncounter.state;else r.encounter=advancedEncounter.state;r.playerResources=advancedEncounter.resources;
      const e=activeJourneyEncounter(r);
      return {state:next,events:[{type:'EXPERIMENT_BIKE_POCKET_UPDATE_ACCEPTED',bodyId:r.bodies.avatar.id,objectId:r.travel.avatar.objectId,combat:copy(r.combat),positionBits:copy(r.bodies.avatar.positionBits),attackInput:blocked?'defense-terminal-blocked':guard&&action.payload.attack?'defense-held-blocked':advanced.attackInput,completion:advanced.completion,encounter:{id:e.id,phase:e.phase,avatarHP:r.playerResources.hp,opponentHP:e.opponentHP,effects:advancedEncounter.effects,defense:copy(e.defense),retreat:copy(e.retreat)},forwardAdmitted:advanced.forwardAdmitted,attackHandler:advanced.attackHandler,motion,chargedUnits:0,remainingUnits:r.resource.units}]};
    },
    HANDOFF_CONTACT(state,action){
      assertAction(state,action);strict(action.payload,['contactId'],'RECOVERY_HANDOFF_PAYLOAD');need(id(action.payload.contactId),'RECOVERY_CONTACT_ID');
      need(!inside(state.rules),'BIKE_POCKET_HANDOFF_DISABLED');need(!isCombatActive(state.rules.combat),'COMBAT_ACTIVE_HANDOFF_DISABLED');
      const next=copy(state),r=next.rules,role=r.mode==='riding'?'bike':'avatar',fromObjectId=r.travel[role].objectId;
      if(role==='bike')need(r.resource.units>0,'RECOVERY_BIKE_DEPLETED');
      const result=handoffFor(r,role,action.payload.contactId);
      if(role==='bike'){
        const actorResult=handoffFor(r,'avatar',action.payload.contactId);need(actorResult.objectId===result.objectId,'RECOVERY_CARRY_CONTACT_MISMATCH');
        r.travel.avatar.objectId=actorResult.objectId;
      }
      r.travel[role].objectId=result.objectId;
      if(r.regionalStory.firstDeparture===null&&result.objectId==='node:J0')r.regionalStory.firstDeparture={actionID:action.actionId,sequence:action.logicalTime,actorID:action.characterId,fromObjectId,objectId:result.objectId,contactId:result.contactId,avatarPositionBits:copy(r.bodies.avatar.positionBits),bikePositionBits:copy(r.bodies.bike.positionBits)};
      if(!journeyInScope(r))r.encounter.defense.held=false;
      return {state:next,events:[{type:'EXPERIMENT_RECOVERY_CONTACT_HANDOFF_ACCEPTED',bodyId:r.bodies[role].id,role,fromObjectId,objectId:result.objectId,contactId:result.contactId,positionBits:r.bodies[role].positionBits}]};
    }
  };
  for(const type of Object.keys(INTERACTIONS))actions[type]=(state,action)=>{
    assertAction(state,action);strict(action.payload,INTERACTIONS[type],'RECOVERY_INTERACTION_PAYLOAD');
    const choice=availableInteractions(state.rules).find(item=>item.type===type&&same(item.payload,action.payload));
    need(choice&&same(choice.payload,action.payload),'RECOVERY_INTERACTION_UNAVAILABLE');
    const next=copy(state),r=next.rules;
    let campaignOperation=null,storyOperation=null,sceneOperation=null,imperialOperation=null,returnWorksOperation=null,serviceRouteOperation=null,returnRepairOperation=null,finalReleaseOperation=null;
    if(DOCKET_TYPES.includes(type))r.waterlineWork=advanceDocket(r,action,corvinAvailable(r));
    if(surveyActions.includes(type))r.waterlineSurvey.push(surveyRecord(r,action));
    if(BAR_ACTIONS.includes(type)) r.maintenanceBars=advanceNativeBars(r,action);
    if(Object.hasOwn(cycleLabels,type)) r.loadedCycle.push({type,actionID:action.actionId,actorID:action.characterId,sequence:action.logicalTime});
    if(handlingActions.includes(type))r.transferPreparation=advanceHandling(r,action);
    if(INLET_ACTIONS.includes(type))r.publicInlet=advanceNativeInlet(r,action);
    if(SLED_ACTIONS.includes(type))r.testSled=advanceNativeSled(r,action);
    if(BRACE_ACTIONS.includes(type))r.shelterBrace=advanceNativeBrace(r,action);
    if(SAMPLE_ACTIONS.includes(type))r.sampleFixture=advanceReservoirSample(r,action);
    if(type==='CAMPAIGN_INTERACT'){
      campaignOperation=campaign.advanceCampaign(r,action);
      campaignOperation.content=testFloorContent(campaignOperation.content,action.payload.interactionId);
    }
    if(Object.hasOwn(FINAL_RELEASE_INTERACTION_PAYLOADS,type)){finalReleaseOperation=advanceFinalRelease(r,{type,payload:action.payload,actionID:action.actionId,sequence:action.logicalTime,actorID:action.characterId});r.finalRelease=finalReleaseOperation.state;if(finalReleaseOperation.occurrence)r.coreTasks=reduceCoreTaskLedger(r.coreTasks,finalReleaseOperation.occurrence,catalog);}
    if(Object.hasOwn(RETURN_REPAIR_INTERACTION_PAYLOADS,type)){returnRepairOperation=advanceReturnRepair(r,{type,payload:action.payload,actionID:action.actionId,sequence:action.logicalTime,actorID:action.characterId});r.returnRepair=returnRepairOperation.state;}
    if(Object.hasOwn(SERVICE_ROUTE_INTERACTION_PAYLOADS,type)){serviceRouteOperation=advanceServiceRoute(r,{type,payload:action.payload,actionID:action.actionId,sequence:action.logicalTime,actorID:action.characterId});r.serviceRoute=serviceRouteOperation.state;}
    if(Object.hasOwn(RETURN_WORKS_INTERACTION_PAYLOADS,type)){
      if(type==='START_RETURN_CYCLE')need(action.logicalTime+96<=LIMIT,'RETURN_WORKS_CYCLE_CAPACITY');
      returnWorksOperation=advanceReturnWorks(r,{type,payload:action.payload,actionID:action.actionId,sequence:action.logicalTime,actorID:action.characterId});r.returnWorks=returnWorksOperation.state;
    }
    if(Object.hasOwn(IMPERIAL_INTERACTION_PAYLOADS,type)){imperialOperation=advanceImperialStory(r,{type,payload:action.payload,actionID:action.actionId,sequence:action.logicalTime,actorID:action.characterId});r.imperialStory=imperialOperation.state;}
    if(type==='STORY_INTERACT'){sceneOperation=advanceRegionalStory(r,{interactionId:action.payload.interactionId,actionID:action.actionId,sequence:action.logicalTime,actorID:action.characterId});r.regionalStory=sceneOperation.state;}
    if(STORY_RELEASE_FIXTURE.steps.some(s=>s.type===type)){
      storyOperation=advanceBikePocketStory(r,{type,actionID:action.actionId,sequence:action.logicalTime,actorID:action.characterId});
      r.storyRelease=storyOperation.state;
      if(storyOperation.occurrence){r.coreTasks=reduceCoreTaskLedger(r.coreTasks,storyOperation.occurrence,catalog);r.storyEvidence=[STORY_RELEASE_FIXTURE.gateEvidence];}
    }
    if(type==='BEGIN_ENCOUNTER'){const key=inside(r)?'pocketEncounter':'encounter';r[key]=beginJourneyEncounter(r[key],r.playerResources,{actionID:action.actionId,sequence:action.logicalTime,actorID:action.characterId},currentBindings(r));}
    let foodOperation=null;
    if(type==='USE_FOOD'){
      foodOperation=consumePlayerFood(r.playerResources,{actionID:action.actionId,sequence:action.logicalTime,actorID:action.characterId,contextID:journeyInScope(r)?activeJourneyEncounter(r).id:r.travel.avatar.objectId,foodId:action.payload.foodId});
      r.playerResources=foodOperation.state;r.coreTasks=reduceCoreTaskLedger(r.coreTasks,foodOperation.occurrence,catalog);
    }
    if(type==='ENTER_BIKE_POCKET'){
      need(docked(r),'BIKE_POCKET_ENTRY_NOT_DOCKED');
      const beforeBody=decodeLocalBody(r.bodies.avatar),returnAnchor=encodeLocalBody({...copy(beforeBody),position:{u:beforeBody.position.u+1,v:beforeBody.position.v}});
      // Validate the exact beside-bike return before accepting any transition.
      actors.avatar.adapter.assertPlacement(decodeLocalBody(returnAnchor),effectiveTravel(r,'avatar'));
      const entry={actionID:action.actionId,sequence:action.logicalTime,actorID:action.characterId,originBits:copy(r.bodies.avatar.positionBits),avatarBody:copy(r.bodies.avatar),bikeBody:copy(r.bodies.bike),travel:copy(r.travel),contacts:availableContacts(r),resource:copy(r.resource),parkedAnchor:copy(r.parkedAnchor),packetLedger:copy(r.packetLedger),storyProgressionUnits:r.storyProgressionUnits,playerResources:copy(r.playerResources),returnAnchor};
      r.pocket.entry=entry;r.pocket.phase='inside';r.parkedAnchor=anchor(r);r.mode='on-foot';r.travel.avatar.objectId=BIKE_POCKET_OBJECT_ID;
      const b=contextFor(r).encounter;r.pocketEncounter=createInitialJourneyEncounterState(b);
      contextFor(r).avatarAdapter.assertPlacement(decodeLocalBody(r.bodies.avatar),effectiveTravel(r,'avatar'));
    }
    if(type==='RETURN_TO_BIKE'){
      const entry=r.pocket.entry;actors.avatar.adapter.assertPlacement(decodeLocalBody(entry.returnAnchor),{...copy(entry.travel.avatar),storyEvidence:copy(r.storyEvidence)});
      r.bodies.avatar=copy(entry.returnAnchor);r.travel.avatar=copy(entry.travel.avatar);r.mode='on-foot';r.pocket.phase='returned';
      r.pocket.return={actionID:action.actionId,sequence:action.logicalTime,actorID:action.characterId,avatarBody:copy(r.bodies.avatar),travel:copy(r.travel.avatar),resource:copy(r.resource),playerResources:copy(r.playerResources)};
    }
    if(type==='DISMOUNT'){r.mode='on-foot';r.parkedAnchor=anchor(r);}
    if(type==='COLLECT_PACKET'){
      const e=r.activeEpisode,p={id:packetId(e.ordinal),episodeId:e.id,ordinal:e.ordinal,targetBikeId:e.targetBikeId,sourceId:action.payload.sourceId,restoreUnits:resources.restoreUnits,status:'carried'};
      need(!r.packetLedger.some(item=>item.id===p.id||item.episodeId===p.episodeId),'RECOVERY_PACKET_DUPLICATE');r.packetLedger.push(p);e.status='carrying';e.packetId=p.id;r.regionalStory.recoveryPickups.push({actionID:action.actionId,sequence:action.logicalTime,actorID:action.characterId,sourceId:p.sourceId,objectId:r.travel.avatar.objectId,positionBits:copy(r.bodies.avatar.positionBits),packetId:p.id});
    }
    if(type==='RESTORE_BIKE'){
      const e=r.activeEpisode,p=r.packetLedger.find(item=>item.id===e.packetId);
      need(p&&p.status==='carried'&&p.episodeId===e.id&&p.targetBikeId===initialBodies.bike.id,'RECOVERY_PACKET_TARGET');
      need(r.resource.units+p.restoreUnits<=resources.capacityUnits,'RECOVERY_RESOURCE_CAPACITY');
      p.status='consumed';r.resource.units+=p.restoreUnits;r.activeEpisode=null;
      need(r.storyProgressionUnits<Number.MAX_SAFE_INTEGER,'RECOVERY_STORY_COUNTER');r.storyProgressionUnits++;
    }
    if(type==='MOUNT'){r.mode='riding';r.parkedAnchor=null;r.encounter.defense.held=false;}
    // Interaction actions never write either body's local position or contact.
    if(!['ENTER_BIKE_POCKET','RETURN_TO_BIKE'].includes(type))need(same(state.rules.bodies,r.bodies)&&same(state.rules.travel,r.travel),'RECOVERY_INTERACTION_MOVED_BODY');
    else need(same(state.rules.bodies.bike,r.bodies.bike)&&same(state.rules.travel.bike,r.travel.bike)&&same(state.rules.resource,r.resource)&&same(state.rules.packetLedger,r.packetLedger)&&same(state.rules.playerResources,r.playerResources),'BIKE_POCKET_TRANSITION_RESOURCES');
    return {state:next,events:[{type:(campaignOperation?'RECONSTRUCTED_CAMPAIGN_INTERACTION_ACCEPTED':finalReleaseOperation?'EXPERIMENT_FINAL_RELEASE_INTERACTION_ACCEPTED':returnRepairOperation?'EXPERIMENT_RETURN_REPAIR_INTERACTION_ACCEPTED':serviceRouteOperation?'EXPERIMENT_SERVICE_ROUTE_INTERACTION_ACCEPTED':returnWorksOperation?'EXPERIMENT_RETURN_WORKS_INTERACTION_ACCEPTED':imperialOperation?'EXPERIMENT_IMPERIAL_STORY_ACCEPTED':sceneOperation?'EXPERIMENT_REGIONAL_SCENE_ACCEPTED':storyOperation?'EXPERIMENT_STORY_RELEASE_'+type+'_ACCEPTED':type==='BEGIN_ENCOUNTER'?'EXPERIMENT_SOUL_PROGRESS_BEGIN_ACCEPTED':type==='USE_FOOD'?'EXPERIMENT_SOUL_PROGRESS_FOOD_CONSUMED':'EXPERIMENT_RECOVERY_'+type+'_ACCEPTED'),...copy(action.payload),...(campaignOperation?{campaign:copy(campaignOperation.content),campaignRecord:copy(campaignOperation.record)}:{}),...(finalReleaseOperation?{finalRelease:copy(finalReleaseOperation.content),occurrence:finalReleaseOperation.occurrence,duplicate:finalReleaseOperation.duplicate??false}:{}),...(returnRepairOperation?{returnRepair:copy(returnRepairOperation.content),duplicate:false}:{}),...(serviceRouteOperation?{serviceRoute:copy(serviceRouteOperation.content),duplicate:serviceRouteOperation.duplicate}:{}),...(returnWorksOperation?{returnWorks:enrichReturnRepairDiagnosticContent(r,returnWorksOperation.content),duplicate:returnWorksOperation.duplicate}:{}),...(imperialOperation?{imperial:copy(imperialOperation.content)}:{}),...(sceneOperation?{scene:copy(sceneOperation.content)}:{}),...(storyOperation?{storyRelease:copy(r.storyRelease),step:storyOperation.record,occurrence:storyOperation.occurrence,gateEvidence:copy(r.storyEvidence)}:{}),...(type==='USE_FOOD'?{actorID:action.characterId,consumption:copy(foodOperation.record),occurrence:copy(foodOperation.occurrence),avatarHP:r.playerResources.hp,remainingPortions:r.playerResources.remainingPortions}:{}),resourceUnits:r.resource.units,storyProgressionUnits:r.storyProgressionUnits}]};
  };
  // Wrap each source reducer once. Completion and its exactly-one occurrence
  // are committed atomically by the same authority action, or not at all.
  for(const type of Object.keys(actions)){const reduce=actions[type];actions[type]=(state,action)=>{
    if (state.rules.maintenanceBars.closed[state.rules.travel.avatar.objectId]) preflightNativeBars(state.rules,action,combatBindings);
    checkCarry(state.rules,action);
    preflightNativeSled(state.rules,action,combatBindings);
    const result=reduce(state,action);
    checkLoadedMovement(state.rules,result.state.rules,action);
    if(type==='NAVIGATION_UPDATE'&&state.rules.mode==='on-foot'&&['open','drain'].includes(state.rules.sampleFixture.valve))result.state.rules.sampleFixture=advanceReservoirSample(result.state.rules,action);
    if(type==='NAVIGATION_UPDATE'){const machineEvent=advanceReturnRepairDiagnosticCycle(result.state.rules,action,returnWorksNumeric,returnRepairNumeric);if(machineEvent)result.events.push(machineEvent);const repairEvent=advanceReturnRepairCycle(result.state.rules,action,returnRepairNumeric);if(repairEvent)result.events.push(repairEvent);}
    if(type==='HOLD_RETURN_FEED')recordReturnRepairDiagnostic(result.state.rules,action,returnRepairNumeric);
    if(result.state.rules.returnRepair.phase==='running')need(action.logicalTime+96-result.state.rules.returnRepair.cycles.at(-1).updates.length<=LIMIT,'RETURN_REPAIR_CYCLE_CAPACITY');
    if(result.state.rules.returnWorks.phase==='running')need(action.logicalTime+96-result.state.rules.returnWorks.cycle.updates.length<=LIMIT,'RETURN_WORKS_CYCLE_CAPACITY');
    recordImperialTravelAction(state.rules,result.state.rules,action);const occurrence=recordLaneTrialAction(state.rules,result.state.rules,action);
    assertImperialLaneTrialCapacity(result.state.rules);
    need(state.revision<LIMIT-1||result.state.rules.laneTrial.activeAttemptId===null,'LANE_TRIAL_CANCEL_SLOT_RESERVED');
    if(occurrence)result.state.rules.coreTasks=reduceCoreTaskLedger(result.state.rules.coreTasks,occurrence,catalog);
    if(Object.hasOwn(LANE_TRIAL_INTERACTION_PAYLOADS,type)||type==='NAVIGATION_UPDATE'&&state.rules.laneTrial.activeAttemptId!==null)result.events.push({type:'EXPERIMENT_LANE_TRIAL_ACCEPTED',actionType:type,attemptId:result.state.rules.laneTrial.attempts.at(-1)?.attemptId??null,occurrence});
    return result;
  };}
  const plugin={id:rulesetId,version,bundleHash,initialPhase:FINAL_RELEASE_PHASE,initialActiveSeatId:OWNER.seatId,initialRules,assertInvariants,availableInteractions,availableContacts,needsUpdate,actions:Object.freeze(actions),deriveFacts:({nextState})=>[{kind:'EXPERIMENT_SOUL_PROGRESS_RECOVERY_ACCEPTED',avatarId:nextState.rules.bodies.avatar.id,bikeId:nextState.rules.bodies.bike.id,mode:nextState.rules.mode,storyProgressionUnits:nextState.rules.storyProgressionUnits}]};
  registerRuleset(plugin);plugins.set(rulesetId,{plugin,references});return plugin;
}

/** Rebuilt candidate seam: returns source reducers/invariants, no runtime/match. */
export function createCampaignSourcePlugin(input){
 assertInputData(input);const {bodies,bindings}=input;
 strict(bodies,['avatar','bike'],'RECOVERY_BODIES');
 return getPlugin({avatar:encodeLocalBody(bodies.avatar),bike:encodeLocalBody(bodies.bike)},bindings);
}

/** Source genesis only, reconstructed from visible prior export; no runtime created. */
export function createCampaignInitialRules(input){
 assertInputData(input);const {bodies,bindings}=input;
 strict(bodies,['avatar','bike'],'RECOVERY_BODIES');
 return getPlugin({avatar:encodeLocalBody(bodies.avatar),bike:encodeLocalBody(bodies.bike)},bindings).initialRules();
}

export function createMaintenanceCampaignSession(input){
  assertInputData(input);const {bodies,bindings,matchId='local-long-route-experiment',replay=null}=input;
  need(typeof matchId==='string'&&/^[A-Za-z0-9_.-]{1,80}$/.test(matchId),'RECOVERY_MATCH_ID');
  strict(bodies,['avatar','bike'],'RECOVERY_BODIES');const initialBodies={avatar:encodeLocalBody(bodies.avatar),bike:encodeLocalBody(bodies.bike)},plugin=getPlugin(initialBodies,bindings);
  const trustedCatalog=createCoreTaskLedger(bindings.coreTasks).catalog;
  const born=createMatchState({matchId,pileInstanceId:matchId+'.long-route',ruleset:plugin,seats:[{...OWNER}],zones:[],cards:[],rulesState:plugin.initialRules()});born.lifecycle='ACTIVE';plugin.assertInvariants(born);
  const runtime=new LocalRuntime();runtime.createMatch(born);const journal=[],accepted=new Set();let serial=0;
  const getAcceptedState=()=>runtime.getAuthorityState(matchId),getAcceptedBodies=()=>{const r=getAcceptedState().rules;return {avatar:decodeLocalBody(r.bodies.avatar),bike:decodeLocalBody(r.bodies.bike)};};
  const getActiveBody=()=>{const r=getAcceptedState().rules;return decodeLocalBody(r.bodies[r.mode==='riding'?'bike':'avatar']);};
  const getAvailableInteractions=()=>copy(plugin.availableInteractions(getAcceptedState().rules));
  function makeEnvelope(type,payload,options={}){
    assertInputData(options);assertRegionalData(payload);const {actionId,expectedRevision}=options;
    const state=getAcceptedState();if(actionId!==undefined)need(typeof actionId==='string'&&/^[A-Za-z0-9_.:-]{1,160}$/.test(actionId),'RECOVERY_ACTION_ID');
    let generated;do{need(serial<Number.MAX_SAFE_INTEGER,'RECOVERY_ACTION_ID_EXHAUSTED');generated=matchId+':long-route:'+(++serial);}while(accepted.has(generated));
    return {protocolId:PROTOCOL_ID,protocolVersion:PROTOCOL_VERSION,actionId:actionId??generated,matchId,expectedRevision:expectedRevision??state.revision,rulesetId:plugin.id,rulesetVersion:plugin.version,...OWNER,characterId:initialBodies.avatar.id,type,payload:copy(payload),logicalTime:state.logicalTime+1};
  }
  const laneTrialEnvelope=()=>fail('COURSE_USES_ORDINARY_NAVIGATION');
  const combatEnvelope=(payload,options)=>{assertRegionalData(payload);assertSoulProgressPayload(payload);return makeEnvelope('NAVIGATION_UPDATE',payload,options);};
  const envelope=()=>fail('RAW_MOVE_DISABLED_USE_NAVIGATION_UPDATE');
  const handoffEnvelope=(contactId,options)=>makeEnvelope('HANDOFF_CONTACT',{contactId},options);
  const interactionEnvelope=(type,options={})=>{
    assertInputData(options);need(Object.hasOwn(INTERACTIONS,type),'RECOVERY_INTERACTION_TYPE');
    if(type==='STORY_INTERACT'||type==='CAMPAIGN_INTERACT')need(Object.hasOwn(options,'payload'),'REGIONAL_SCENE_CHOICE_REQUIRED');
    const payload=Object.hasOwn(options,'payload')?options.payload:getAvailableInteractions().find(item=>item.type===type)?.payload;
    need(payload!==undefined,'RECOVERY_INTERACTION_UNAVAILABLE');return makeEnvelope(type,payload,options);
  };
  function submit(action){
    canonicalJson(action);strict(action,ENVELOPE,'RECOVERY_ENVELOPE');need(typeof action.actionId==='string'&&/^[A-Za-z0-9_.:-]{1,160}$/.test(action.actionId),'RECOVERY_ACTION_ID');need(journal.length<LIMIT||accepted.has(action.actionId),'RECOVERY_HISTORY_LIMIT');
    const snapshot=copy(action),before=getAcceptedState().revision,result=runtime.submitAction(snapshot);
    if(getAcceptedState().revision>before){
      journal.push({action:snapshot,receipt:copy(result.receipt)});accepted.add(snapshot.actionId);
      const prefix=matchId+':long-route:',suffix=snapshot.actionId.startsWith(prefix)?snapshot.actionId.slice(prefix.length):'';
      if(/^[1-9][0-9]*$/.test(suffix)&&Number.isSafeInteger(Number(suffix)))serial=Math.max(serial,Number(suffix));
    }
    return result;
  }
  function exportReplay(){const body={schema:REPLAY_SCHEMA,matchId,bindingHash:plugin.bundleHash,genesisHash:hashValue(born),actionSerial:serial,actions:copy(journal),stateHash:hashValue(getAcceptedState())};return {...body,replayHash:hashValue(body)};}
  if(replay!==null){
    canonicalJson(replay);strict(replay,['schema','matchId','bindingHash','genesisHash','actionSerial','actions','stateHash','replayHash'],'RECOVERY_REPLAY');
    need(replay.schema===REPLAY_SCHEMA&&replay.matchId===matchId&&replay.bindingHash===plugin.bundleHash&&replay.genesisHash===hashValue(born)&&Array.isArray(replay.actions)&&replay.actions.length<=LIMIT&&Number.isSafeInteger(replay.actionSerial)&&replay.actionSerial>=0,'RECOVERY_REPLAY_PROFILE');
    const {replayHash,...replayBody}=replay;need(hashValue(replayBody)===replayHash,'RECOVERY_REPLAY_CHECKSUM');
    const ids=new Set();for(const entry of replay.actions){strict(entry,['action','receipt'],'RECOVERY_REPLAY_ENTRY');need(!ids.has(entry.action?.actionId),'RECOVERY_REPLAY_DUPLICATE');ids.add(entry.action?.actionId);const result=submit(entry.action);need(same(result.receipt,entry.receipt),'RECOVERY_REPLAY_RECEIPT');}
    need(hashValue(getAcceptedState())===replay.stateHash,'RECOVERY_REPLAY_STATE');need(replay.actionSerial>=serial,'RECOVERY_REPLAY_SERIAL');serial=replay.actionSerial;
  }
  return Object.freeze({getAcceptedState,getAcceptedBodies,sampleFixtureNeedsUpdate:()=>['open','drain'].includes(getAcceptedState().rules.sampleFixture.valve),getFinalReleaseSummary:(actorID)=>summarizeFinalRelease(getAcceptedState().rules,actorID),getFinalReleaseInteractions:()=>getFinalReleaseInteractions(getAcceptedState().rules),getFinalReleaseContent:(type=null)=>getFinalReleaseContent(getAcceptedState().rules,type),getReturnRepairSummary:(actorID)=>summarizeReturnRepair(getAcceptedState().rules,actorID),getReturnRepairInteractions:()=>getReturnRepairInteractions(getAcceptedState().rules),getReturnRepairContent:(type=null)=>getReturnRepairContent(getAcceptedState().rules,type),returnRepairNeedsUpdate:()=>getAcceptedState().rules.returnRepair.phase==='running',getServiceRouteSummary:(actorID)=>summarizeServiceRoute(getAcceptedState().rules,actorID),getServiceRouteInteractions:()=>{const r=getAcceptedState().rules;return getServiceRouteInteractions(r).filter(i=>i.type!=='HOLD_RETURN_FEED'||r.returnRepair.phase!=='running');},getServiceRouteContent:(type=null)=>getServiceRouteContent(getAcceptedState().rules,type),getReturnWorksSummary:(actorID)=>summarizeReturnWorks(getAcceptedState().rules,actorID),getReturnWorksInteractions:()=>{const r=getAcceptedState().rules;return getReturnWorksInteractions(r).filter(i=>i.type!=='INSPECT_RETURN_PIECE'||r.returnRepair.t1Placement==='tray');},getReturnWorksContent:(type=null)=>getReturnRepairDiagnosticContent(getAcceptedState().rules,type),returnWorksNeedsUpdate:()=>getAcceptedState().rules.returnWorks.phase==='running',navigationEnvelope:combatEnvelope,navigationUpdate:(payload,options)=>submit(combatEnvelope(payload,options)),getImperialStorySummary:(actorID)=>summarizeImperialStory(getAcceptedState().rules,actorID),getImperialInteractions:()=>getImperialStoryInteractions(getAcceptedState().rules),getImperialContent:(interactionId=null)=>getImperialStoryContent(getAcceptedState().rules,interactionId),laneTrialEnvelope,laneTrialUpdate:(payload,options)=>submit(laneTrialEnvelope(payload,options)),getLaneTrialSummary:()=>summarizeLaneTrial(getAcceptedState().rules),laneTrialNeedsUpdate:()=>getAcceptedState().rules.laneTrial.activeAttemptId!==null,getRegionalStorySummary:(actorID)=>summarizeRegionalStory(getAcceptedState().rules,actorID),getSceneInteractions:()=>getRegionalStoryInteractions(getAcceptedState().rules),getSceneContent:(interactionId=null)=>getRegionalStoryContent(getAcceptedState().rules,interactionId),getActiveEncounter:()=>copy(activeJourneyEncounter(getAcceptedState().rules)),getBikePocketSummary:()=>summarizeBikePocket(getAcceptedState().rules),getContextSummary:()=>summarizeBikePocket(getAcceptedState().rules),getStoryReleaseSummary:()=>summarizeStoryRelease(getAcceptedState().rules),storyReleaseNeedsUpdate:()=>plugin.needsUpdate(getAcceptedState().rules),getAcceptedOpponent:()=>decodeLocalBody(activeJourneyEncounter(getAcceptedState().rules).opponent.body),defenseNeedsUpdate:()=>plugin.needsUpdate(getAcceptedState().rules),getCoreTaskSummary:()=>summarizeCoreTaskLedger(getAcceptedState().rules.coreTasks,trustedCatalog),soulProgressNeedsUpdate:()=>plugin.needsUpdate(getAcceptedState().rules),encounterNeedsUpdate:()=>plugin.needsUpdate(getAcceptedState().rules),getActiveBody,getAcceptedBody:getActiveBody,getTravelContext:()=>{const r=getAcceptedState().rules;return {...copy(r.travel[r.mode==='riding'?'bike':'avatar']),storyEvidence:effectiveTravel(r,r.mode==='riding'?'bike':'avatar').storyEvidence};},getAvailableInteractions,getAvailableContacts:()=>copy(plugin.availableContacts(getAcceptedState().rules)),envelope,handoffEnvelope,interactionEnvelope,combatEnvelope,submit,combatUpdate:(payload,options)=>submit(combatEnvelope(payload,options)),move:(delta,options)=>submit(envelope(delta,options)),handoff:(contactId,options)=>submit(handoffEnvelope(contactId,options)),interact:(type,options)=>submit(interactionEnvelope(type,options)),exportReplay,getEvents:()=>runtime.getEvents(matchId),bindingHash:plugin.bundleHash});
}

export const createExperimentalCampaignSession=createMaintenanceCampaignSession;
