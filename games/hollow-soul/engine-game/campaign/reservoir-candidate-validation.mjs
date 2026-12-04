// Versioned validator for the physically observed AF07 sample.
/** DISCONNECTED candidate validation components, not a session/authority bypass.
 * Extension placement checks do not establish traversal or recovery provenance.
 * Ledger checks retain original event validators; full source invariants still
 * must run in a future combined authority. No positions/records are rewritten. */
import {decodeLocalBody} from '../../experiments/object-local-motion/fp32-wire.mjs';
import {assertRegionalData} from '../../experiments/object-local-motion/regional-story-state.mjs';
import {assertPlayerResources,foodOccurrencesFromResources} from '../../experiments/object-local-motion/player-resource-state.mjs';
import {assertStoryReleaseState,storyEvidenceFromRelease,storyOccurrenceFromRelease} from '../../experiments/object-local-motion/story-release-state.mjs';
import {assertLaneTrialState,laneTrialOccurrence} from '../../experiments/object-local-motion/imperial-lane-trial-state.mjs';
import {assertFinalReleaseState,finalReleaseOccurrence} from '../../experiments/object-local-motion/final-release-state.mjs';
import {createCoreTaskLedger,reduceCoreTaskLedger} from '../../experiments/object-local-motion/core-task-ledger.mjs';
import {campaignCatalog,campaignWorldOccurrences} from './catalog.mjs';
import {createCampaignProgression} from './reservoir-progression.mjs';
import {createCampaignGeometryAdapter,CAMPAIGN_GEOMETRY_OBJECTS} from './geometry.mjs';
import {createPlacedCampaignExtension} from './data/extension-binding.mjs';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),need=(v,c)=>{if(!v)throw Error(c);};
const metadata=({positionBits,...rest})=>rest;
export function createCandidateValidation({initialBodies,startProfile='A',fixtureRole='hollow',extension=createPlacedCampaignExtension()}){
 assertRegionalData(initialBodies);need(['A','B'].includes(startProfile)&&['hollow','real'].includes(fixtureRole),'CANDIDATE_VALIDATION_PROFILE');
 const original=structuredClone(initialBodies),placed=createPlacedCampaignExtension();
 // This factory selects the published numerical candidate, not arbitrary geometry.
 need(same(extension,placed),'CANDIDATE_VALIDATION_EXTENSION');
 for(const role of ['avatar','bike'])decodeLocalBody(original[role]);
 const adapters=Object.fromEntries(['avatar','bike'].map(role=>[role,createCampaignGeometryAdapter({startProfile,role})]));
 const progression=createCampaignProgression(placed),catalog=campaignCatalog(fixtureRole),ids=new Set(CAMPAIGN_GEOMETRY_OBJECTS.map(o=>o.id));
 function assertExtensionPlacement(body,travel,role){
  assertRegionalData(body);assertRegionalData(travel);need(['avatar','bike'].includes(role),'CANDIDATE_PLACEMENT_ROLE');
  need(ids.has(travel.objectId),'CANDIDATE_EXTENSION_OBJECT_REQUIRED');
  need(same(Object.keys(travel).sort(),['objectId','storyEvidence'])&&same(travel.storyEvidence,[]),'CANDIDATE_TRAVEL_FIELDS');
  need(same(metadata(body),metadata(original[role])),'CANDIDATE_BODY_IDENTITY');
  adapters[role].assertPlacement(decodeLocalBody(body),{objectId:travel.objectId,storyEvidence:[]});return true;
 }
 function assertCombinedLedger(state){
  assertRegionalData(state);const r=state.rules,t=state.logicalTime;
  need(r&&Number.isSafeInteger(t)&&t>=0&&state.revision===t&&(t===0?state.lastActionId===null:typeof state.lastActionId==='string'&&state.lastActionId.length>0),'CANDIDATE_LEDGER_ENVELOPE');
  need(same(r.coreTasks.catalog,catalog),'CANDIDATE_LEDGER_CATALOG');
  need(same(metadata(r.bodies.avatar),metadata(original.avatar))&&same(metadata(r.bodies.bike),metadata(original.bike)),'CANDIDATE_BODY_IDENTITY');
  const context={logicalTime:t,lastActionId:state.lastActionId,actorID:r.bodies.avatar.id};
  assertPlayerResources(r.playerResources,context);assertStoryReleaseState(r.storyRelease,r.bodies.avatar.id,context);need(same(r.storyEvidence,storyEvidenceFromRelease(r.storyRelease)),'CANDIDATE_GATE_EVIDENCE');
  assertLaneTrialState(r,context,startProfile);assertFinalReleaseState(r,context);progression.assertCampaignState(state);
  if(r.campaign.records.length)need(r.finalRelease.record!==null&&r.campaign.records.every(c=>c.sequence>r.finalRelease.record.sequence),'CANDIDATE_SOURCE_RELEASE_REQUIRED');
  const events=[...foodOccurrencesFromResources(r.playerResources),...r.laneTrial.attempts.filter(a=>a.status==='completed').map(laneTrialOccurrence),...campaignWorldOccurrences(r.campaign.records)];
  if(r.storyRelease.phase==='released')events.push(storyOccurrenceFromRelease(r.storyRelease.steps[2]));if(r.finalRelease.record)events.push(finalReleaseOccurrence(r.finalRelease.record));
  // A source action cannot also mint a continuation occurrence at the same tick.
  const times=new Set();for(const e of events){need(!times.has(e.sequence),'CANDIDATE_OCCURRENCE_COLLISION');times.add(e.sequence);}
  let expected=createCoreTaskLedger(catalog);for(const e of events.toSorted((a,b)=>a.sequence-b.sequence))expected=reduceCoreTaskLedger(expected,e,catalog);
  need(same(r.coreTasks,expected),'CANDIDATE_UNRECOGNIZED_OCCURRENCE');return true;
 }
 return Object.freeze({assertExtensionPlacement,assertCombinedLedger,scope:'disconnected-components; not a full source authority validator'});
}
