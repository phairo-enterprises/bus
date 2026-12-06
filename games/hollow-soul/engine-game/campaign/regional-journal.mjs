import {firstDungeonJournal} from './first-dungeon-scenes.mjs';
import {presentTovanFirstMeeting} from './tovan-first-meeting.mjs';
import {presentCounterRoadReturn} from './counter-road-return.mjs';
import {presentBrinWorkFollowup} from './brin-work-followup.mjs';
import {REGIONAL_STORY_INTERACTIONS,regionalStoryLines} from '../../experiments/object-local-motion/regional-story-content.mjs';

export function presentRegionalScene(rules,page) {
  const brin = presentBrinWorkFollowup(rules,page);
  const counter = presentCounterRoadReturn(rules,brin);
  return presentTovanFirstMeeting(rules,counter);
}

// Reconstruct each visit from its own recorded variant, including repeat visits.
export function regionalJournal(rules) {
  const entries = firstDungeonJournal(rules);
  for (const record of rules.regionalStory.records) {
    if (record.actorID !== rules.bodies.avatar.id) continue;
    const source = REGIONAL_STORY_INTERACTIONS.find(scene =>
      scene.id === record.interactionId && scene.sceneId === record.sceneId &&
      scene.objectId === record.objectId);
    if (!source) throw Error('REGIONAL_JOURNAL_SOURCE');
    const lines = regionalStoryLines(record.interactionId,record.variant);
    entries.push(presentRegionalScene(rules,{...structuredClone(record),label:source.label,lines}));
  }
  return entries.sort((a,b) => a.sequence-b.sequence);
}
