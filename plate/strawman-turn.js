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
const timedScript=script=>Array.isArray(script?.presses) && Number.isSafeInteger(script.startTick) && script.startTick>=0;
export function recordingPresses(turn) {
  return timedScript(turn?.script) &&
    (turn.phase==='waiting' || turn.phase==='playback' && turn.remaining>0);
}
export function turnPlateInput(script, first, choice=script.choice, tick) {
  const movement = first ? script.firstMove??script : script;
  const {x,z} = turnVector(movement.x, movement.z, choice);
  const input = {...script.held,left:x<0,right:x>0,forward:z<0,backward:z>0,stick:null};
  if (movement.stick && choice !== 'stop') {
    const vector = turnVector(movement.stick.x, movement.stick.z, choice);
    input.stick = {...movement.stick,...vector};
  }
  for (const key of ['jump','dash','dive','shoot','teleport','switchMode']) input[key] = first && script.pulses[key];
  input.jumpHeld = script.held.jump || input.jump;
  input.diveHeld = script.held.dive || input.dive;
  input.shootHeld = script.held.shoot;
  input.clutch = script.held.clutch || (first && script.pulses.clutch);
  // Replay at the admitted simulation tick, independent of render batches
  // or receipt time. The optional record never supplies a body or abilities.
  if(Number.isSafeInteger(tick) && timedScript(script)){
    for(const event of script.presses){
      if(event?.tick!==tick || !Number.isSafeInteger(event.pressed) ||
          event.pressed<script.startTick || event.pressed>=tick)continue;
      if(event.action==='jump')input.jump=input.jumpHeld=true;
      if(event.action!=='dash' || !event.direction)continue;
      const {left,right,forward,backward,stick}=event.direction;
      if(![left,right,forward,backward].every(key=>typeof key==='boolean'))continue;
      if(stick!==null && (!stick || left || right || forward || backward ||
          ![stick.x,stick.z,stick.strength].every(Number.isSafeInteger) || (!stick.x && !stick.z) ||
          Math.abs(stick.x)>1024 || Math.abs(stick.z)>1024 || stick.strength<1 || stick.strength>1024))continue;
      if(left!==right || forward!==backward || stick)
        Object.assign(input,{dash:true,left,right,forward,backward,stick});
    }
  }
  return input;
}
