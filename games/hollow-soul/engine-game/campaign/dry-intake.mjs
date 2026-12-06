import {workshopReturn} from './workshop-return.mjs';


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

export function dryIntakePage(rules, page, contacts) {
  const room = rules.travel.avatar.objectId;
  if (room !== 'starter:B3' && room !== 'starter:B13') return page;
  if (rules.mode !== 'on-foot' || rules.pocket.phase === 'inside') return page;
  const inspected = rules.regionalStory.records.some(record =>
    record.actorID === rules.bodies.avatar.id && record.interactionId === 'INSPECT_INTAKE_RESULT');
  const route = inspected && page?.interactionId === 'INSPECT_INTAKE_RESULT' && !page.route
    ? workshopReturn(rules, contacts, 'the exchange', {u:296, v:room === 'starter:B3' ? 54 : 34},
      room === 'starter:B3' ? 'starter:B13:to' : 'starter:B13:from') : null;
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
