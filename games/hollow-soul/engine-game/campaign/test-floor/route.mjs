import {NATIVE_BRACE,hasOwnPinnedBrace} from '../shelter-brace/native-state.mjs';

// AF08. The controls remain authoritative. Never count idle time as a sled action.
export function stationStep(r,stops){
  const actor=r.bodies.avatar.id, brace=r.shelterBrace, sled=r.testSled;
  const has=t=>r.campaign.tokens.includes(t);
  const local=(anchor,command,destination,label)=>({objectId:NATIVE_BRACE.objectId,anchor,command,destination,label});
  // Carrying the original brace bars room changes, even on an out-of-order visit.
  if(brace?.phase==='carried') return brace.holder===actor
    ? local(NATIVE_BRACE.control,'PIN_SHELTER_BRACE','the shelter pin','Pin the original brace in place'):null;
  if(!sled || !has('PUBLIC_FEED_ISOLATED') || r.publicInlet.outlet?.actorID!==actor) return null;
  const control=stops.get('ISOLATE_TEST_FLOOR');
  if(!has('TEST_FLOOR_ISOLATED')) return {...control,label:'Isolate power to the return sled'};
  if(!sled.verified){
    const {anchor,objectId,destination}=control;
    const action=(command,label)=>({anchor,objectId,destination,command,label});
    if(sled.phase==='coasting-unverified') return action('STOP_SLED','Engage the sled stop');
    if(sled.phase==='stopping') return action('ADVANCE_SLED',
      'Monitor the stopping sled (step '+(sled.updates+1)+' of 10)');
    if(sled.phase==='settled') return action('VERIFY_SLED','Check the settled sled at the control');
    return null;
  }
  if(!brace || has('SHELTER_FEED_ISOLATED')) return null;
  if(brace.phase==='rack') return local(NATIVE_BRACE.rack,'TAKE_SHELTER_BRACE',
    'the shelter brace rack','Take the original shelter brace');
  return hasOwnPinnedBrace(r)?stops.get('SECURE_SHELTER_RETURN'):null;
}
