import {workshopReturn} from './workshop-return.mjs';

function wheelText(phase, inspected) {
  if (phase === 'jammed') return 'The wheel is jammed. Stay on the dry side until the support takes the load.';
  if (phase === 'unloaded') return 'The support bears the load. The jam is loose enough to remove.';
  if (phase === 'restored') return inspected
    ? 'The old fitting carries the load. The new one lies on the bench.'
    : 'The landing wheel turns again. Inspect the turning wheel beside Sella.';
}

// FL02. Hearing Sella describe the repair cannot substitute for seeing it.
export function lowerSluicePage(rules, page, contacts) {
  const room = rules.travel.avatar.objectId;
  const landing = room === 'starter:A3';
  if (!landing && room !== 'starter:A13') return page;
  if (rules.mode !== 'on-foot' || rules.pocket.phase === 'inside') return page;
  const story = rules.regionalStory;
  const heard = (id, variant) => story.records.some(row => row.actorID === rules.bodies.avatar.id &&
    row.interactionId === id && (!variant || row.variant === variant));
  const inspected = heard('INSPECT_SLUICE_RESULT');
  const route = !page?.route && inspected && heard('ASK_SELLA','restored') &&
    ['ASK_SELLA','INSPECT_SLUICE_RESULT'].includes(page?.interactionId)
    ? workshopReturn(rules, contacts, 'the trade lane', {u:landing ? 172 : 196,v:-66},
      landing ? 'starter:A13:to' : 'starter:A13:from') : null;
  if (!landing && !route) return page;
  const current = page ?? {label:'Lower Sluice',lines:[]};
  const lines = [...current.lines];
  const observation = landing && wheelText(story.mechanisms.sluice, inspected);
  if (observation) lines.push({speaker:'SLUICE',text:observation});
  if (route) lines.push({speaker:'ROUTE',text:route.text});
  return route ? {...current,lines,route} : {...current,lines};
}
