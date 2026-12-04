const tau=2*Math.PI;
const wrap=angle=>angle%tau;
export const eyeHeading=actor=>actor.lookX || actor.lookZ ? Math.atan2(actor.lookX,actor.lookZ) : (actor.facing<0?-1:1)*Math.PI/2;

export const eyeManeuvers=[
  ['front','Front flip','lookPitch',-1],['back','Back flip','lookPitch',1],
  ['left','Left roll','lookRoll',1],['right','Right roll','lookRoll',-1]
];

// Pitch is elevation above the horizon. Roll is around the eye's local +Z.
// Keep heading even at the two poles so a full turn has no discontinuity.
export function turnEye(actor,dx,dy,bank=0){
  if(![dx,dy,bank].every(Number.isFinite))return false;
  if(dx){
    const heading=eyeHeading(actor)-dx*.008;
    actor.lookX=Math.round(1024*Math.sin(heading));
    actor.lookZ=Math.round(1024*Math.cos(heading));
    if(actor.lookX)actor.facing=Math.sign(actor.lookX);
  }
  actor.lookPitch=wrap((actor.lookPitch??0)-dy*.006);
  actor.lookRoll=wrap((actor.lookRoll??0)+bank);
  return true;
}

export function startEyeManeuver(actor,id){
  const move=eyeManeuvers.find(entry=>entry[0]===id);
  if(!move || actor.eyeManeuver)return false;
  actor.eyeManeuver={axis:move[2],sign:move[3],step:0};
  return true;
}

export function stepEyeManeuver(actor){
  const move=actor.eyeManeuver;
  if(!move)return;
  const duration=72; // 0.6 seconds at the fixed 120 Hz simulation rate.
  const ease=t=>t*t*(3-2*t);
  const before=ease(move.step/duration);
  const after=ease(++move.step/duration);
  const value=wrap((actor[move.axis]??0)+move.sign*tau*(after-before));
  actor[move.axis]=Math.abs(value)<1e-12 || Math.abs(Math.abs(value)-tau)<1e-12 ? 0 : value;
  if(move.step===duration)delete actor.eyeManeuver;
}

// Measure the actual arc around the on-screen sphere. atan2 handles the seam
// at +/-π and permits repeated turns without lifting the mouse.
export function bankFromDrag(canvas,anchor,x,y,dx,dy){
  const rect=canvas.getBoundingClientRect();
  const cx=rect.left+(anchor?.x??rect.width/2),cy=rect.top+(anchor?.y??rect.height/2);
  const ax=x-dx-cx,ay=y-dy-cy,bx=x-cx,by=y-cy;
  if(Math.min(Math.hypot(ax,ay),Math.hypot(bx,by))<8)return 0;
  return Math.atan2(ax*by-ay*bx,ax*bx+ay*by);
}
