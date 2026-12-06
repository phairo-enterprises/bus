import {bitsToVector} from '../../experiments/object-local-motion/fp32-wire.mjs';

// Draft 8 FL04. Running the test and inspecting its result are separate actions.
function intakeLines(phase, inspected) {
  if (phase === 'untested') return ['The test cradle is empty. A rejected part lies beside it.'];
  if (phase === 'seated') return ['The assembly is seated in the test fixture. The test has not run.'];
  if (phase !== 'proven') return [];
  if (!inspected) return [
    'The mechanism has completed its test movement.',
    'The result still needs inspection at the strainer.'
  ];
  return [
    'The test holds at this setting.',
    'The working assembly stays installed. The loose rejected part stays on the bench.',
    'The empty channel leads back toward the exchange.'
  ];
}

function returnStep(rules, room, contacts) {
  const destination = 'the exchange';
  const target = {u:296, v:room === 'starter:B3' ? 54 : 34};
  const position = bitsToVector(rules.bodies.avatar.positionBits);
  const contact = room === 'starter:B3' ? 'starter:B13:to' : 'starter:B13:from';
  if (contacts().some(entry => entry.contactId === contact)) {
    return {destination,target,contact,text:'Take the passage back toward the exchange.'};
  }
  if (position.u === target.u && position.v === target.v) return null;
  const heading = position.u !== target.u ? (position.u < target.u ? 'east' : 'west')
    : (position.v < target.v ? 'north' : 'south');
  return {destination,target,heading,text:'Walk '+heading+' toward the exchange.'};
}

export function dryIntakePage(rules, page, contacts) {
  const room = rules.travel.avatar.objectId;
  if (room !== 'starter:B3' && room !== 'starter:B13') return page;
  if (rules.mode !== 'on-foot' || rules.pocket.phase === 'inside') return page;
  const inspected = rules.regionalStory.records.some(record =>
    record.actorID === rules.bodies.avatar.id && record.interactionId === 'INSPECT_INTAKE_RESULT');
  const route = inspected && page?.interactionId === 'INSPECT_INTAKE_RESULT' && !page.route
    ? returnStep(rules,room,contacts) : null;
  if (room !== 'starter:B3' && !route) return page;
  const current = page ?? {label:'Dry Intake',lines:[]};
  const lines = [...current.lines];
  if (room === 'starter:B3') {
    const observations = intakeLines(rules.regionalStory.mechanisms.intake,inspected);
    lines.push(...observations.map(text => ({speaker:'INTAKE',text})));
  }
  if (route) lines.push({speaker:'ROUTE',text:route.text});
  return route ? {...current,lines,route} : {...current,lines};
}
