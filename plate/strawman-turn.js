// These choices are relative to the movement command captured at submission.
// The same command can drive a speculative body, a local turn or a peer race.
export const turnChoices = ['continue', 'stop', 'reverse'];
export const peerRewindSlots=40;
export function turnVector(x, z, choice) {
  const sign = choice === 'reverse' ? -1 : choice === 'stop' ? 0 : 1;
  return {x: sign * x, z: sign * z};
}
export function reactionChoice(choice, contact, landing, reactions) {
  const reaction=contact && reactions.reaction!=='continue'?reactions.reaction:landing?reactions.landing:'continue';
  if(reaction==='stop' || choice==='stop')return 'stop';
  if(reaction==='reverse')return choice==='reverse'?'continue':'reverse';
  return choice;
}
export function turnPlateInput(script, first, choice=script.choice) {
  const {x,z} = turnVector(script.x, script.z, choice);
  const input = {...script.held,left:x<0,right:x>0,forward:z<0,backward:z>0,stick:null};
  if (script.stick && choice !== 'stop') {
    const vector = turnVector(script.stick.x, script.stick.z, choice);
    input.stick = {...script.stick,...vector};
  }
  for (const key of ['jump','dash','dive','shoot','teleport','switchMode']) input[key] = first && script.pulses[key];
  input.jumpHeld = script.held.jump || input.jump;
  input.diveHeld = script.held.dive || input.dive;
  input.shootHeld = script.held.shoot;
  return input;
}
