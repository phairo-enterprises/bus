import {
  REGIONAL_STORY_INTERACTIONS, regionalStoryLines
} from '../../experiments/object-local-motion/regional-story-content.mjs';

const scenes = new Map(REGIONAL_STORY_INTERACTIONS.map(scene => [scene.id, scene]));

function nextWorkshopAction(story, room, actorID) {
  const heard = (id, variant) => story.records.some(record => record.actorID === actorID &&
    record.interactionId === id && (!variant || record.variant === variant));

  if (room === 'starter:A3') {
    if (story.mechanisms.sluice === 'jammed') return 'RELIEVE_SLUICE_LOAD';
    if (story.mechanisms.sluice === 'unloaded') return 'CLEAR_SLUICE_JAM';
    if (!heard('INSPECT_SLUICE_RESULT')) return 'INSPECT_SLUICE_RESULT';
    if (!heard('ASK_SELLA', 'restored')) return 'ASK_SELLA';
  }
  if (room === 'starter:B3') {
    if (story.mechanisms.intake === 'untested') return 'SEAT_INTAKE_TEST';
    if (story.mechanisms.intake === 'seated') return 'RUN_INTAKE_TEST';
    if (!heard('INSPECT_INTAKE_RESULT')) return 'INSPECT_INTAKE_RESULT';
  }
  return null;
}

// Reconstruct only accepted dialogue. A nearby, available scene may have a
// different variant when repeated, so it cannot stand in for a saved receipt.
export function regionalCampaignPage(rules, session, otherPage, id) {
  const story = rules.regionalStory;
  const actorID = rules.bodies.avatar.id;
  const record = story.records.findLast(row => row.actorID === actorID && (!id || row.interactionId === id));
  if (!record || (otherPage && otherPage.sequence >= record.sequence)) return otherPage;
  const scene = scenes.get(record.interactionId);
  const lines = regionalStoryLines(scene.id, record.variant);
  const page = { ...structuredClone(record), label: scene.label, lines };

  const room = rules.travel.avatar.objectId;
  if (id || rules.mode !== 'on-foot' || room !== record.objectId) return page;
  const next = scenes.get(nextWorkshopAction(story, room, actorID));
  if (!next) return page;
  const target = { ...next.anchor };
  const destination = next.label;
  const offer = session.getSceneInteractions().find(option => option.payload.interactionId === next.id);
  let route;
  if (offer) {
    route = { destination, target, command:offer.type, interactionId:next.id, text:destination + '.' };
  } else {
    const position = session.getAcceptedBodies().avatar.position;
    const axis = position.u !== target.u ? 'u' : 'v';
    if (position[axis] === target[axis]) return page;
    const forward = position[axis] < target[axis];
    const heading = axis === 'u' ? (forward ? 'east' : 'west') : (forward ? 'north' : 'south');
    route = { destination, target, heading, text:'Walk ' + heading + ' to ' + destination.toLowerCase() + '.' };
  }
  return { ...page, route, lines:[...lines, { speaker:'ROUTE', text:route.text }] };
}
