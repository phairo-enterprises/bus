import {firstDungeonJournal} from './first-dungeon-scenes.mjs';
import {firstDungeonPlate} from './first-dungeon-plate.mjs';
import {STORY_RELEASE_FIXTURE} from '../../experiments/object-local-motion/story-release-state.mjs';

const directions = [
  'Interrupt the feed at the marked control.',
  'Follow the passage to the regulator and stabilize it.',
  'Continue to the gate control and operate the release.',
  'Retrace the approach on foot to the parked bike.'
];

export function buriedPumpPage(r, page, interactionId) {
  if (interactionId && !STORY_RELEASE_FIXTURE.steps.some(step=>step.type===interactionId)) return page;
  const scene = firstDungeonJournal(r).findLast(row=>!interactionId || row.interactionId===interactionId);
  if (scene && (!page || scene.sequence>page.sequence)) page=scene;
  if (interactionId || r.mode!=='on-foot' || r.pocket.phase==='inside') return page;
  if (!STORY_RELEASE_FIXTURE.steps.some(step=>step.objectId===r.travel.avatar.objectId)) return page;
  const plate=firstDungeonPlate(r);
  if (!plate && page!==scene) return page;
  const current=page??{label:'Buried Pump',lines:[]};
  const lines=[...current.lines];
  if (plate) lines.push({speaker:plate.speaker,text:plate.text});
  lines.push({speaker:'ROUTE',text:directions[r.storyRelease.steps.length]});
  return {...current,lines};
}
