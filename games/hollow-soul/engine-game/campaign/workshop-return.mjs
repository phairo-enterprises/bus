import {bitsToVector} from '../../experiments/object-local-motion/fp32-wire.mjs';

export function workshopReturn(rules, contacts, destination, target, contact) {
  const position = bitsToVector(rules.bodies.avatar.positionBits);
  if (contacts().some(entry => entry.contactId === contact)) {
    return {destination,target,contact,text:'Take the passage back toward '+destination+'.'};
  }
  if (position.u === target.u && position.v === target.v) return null;
  const heading = position.u !== target.u ? (position.u < target.u ? 'east' : 'west')
    : (position.v < target.v ? 'north' : 'south');
  return {destination,target,heading,text:'Walk '+heading+' toward '+destination+'.'};
}
