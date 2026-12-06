// Retained Hollow Soul navigation turns the body before admitting a forward
// movement. An owner pays for the actual distance travelled by their bike.
const fp=Math.fround,pi=fp(Math.PI),twoPi=fp(Math.PI*2);
function normalize(angle){
  if(angle>pi)return fp(angle-twoPi);
  if(angle<=-pi)return fp(angle+twoPi);
  return angle || 0;
}
function difference(target,current){
  const error=fp(target-current);
  if(error>pi)return fp(error-twoPi);
  if(error<-pi)return fp(error+twoPi);
  return error;
}
function turn(body,target){
  const current=normalize(fp(body.facing)),error=difference(target,current),magnitude=Math.abs(error);
  const step=Math.min(magnitude,Math.max(fp(magnitude*fp(.2)),fp(Math.PI/36)));
  body.facing=step===magnitude?target:normalize(fp(current+Math.sign(error)*step));
  body.targetFacing=target;
}
export function face(state,mover,heading){
  const target=normalize(fp(heading)),actor=state.actors[state.player];
  turn(mover,target);
  if(mover!==actor)turn(actor,target);
  return Math.abs(difference(target,mover.facing))<fp(Math.PI/4);
}
export function idle(state){
  const actor=state.actors[state.player];
  turn(actor,actor.targetFacing??actor.facing);
  if(state.mount){
    const vehicle=state.actors[state.mount];
    turn(vehicle,vehicle.targetFacing??vehicle.facing);
  }
}

const cost=(before,x,y)=>8*(Math.abs(x-before.x)+Math.abs(y-before.y));
export function canMove(state,mover,before,x,y){
  return !state.mount || cost(before,x,y)<=mover.units;
}

export function moved(state,mover,before){
  if(!state.mount || !mover.units)return;
  mover.units-=cost(before,mover.x,mover.y);
  if(!mover.units)state.recovery={bikeId:mover.id,status:'needs-packet'};
}
