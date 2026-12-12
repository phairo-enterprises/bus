import {PLATE_HZ,PLATE_SCALE,stepPlateBody} from './plate-movement.js?v=void-20261202-1';
import {residentPathBlocked} from './resident-navigation.js';

const scale=PLATE_SCALE;

// Route selection stays with the tour or the authored rehearsal. Both steer
// through the same cabinet contacts and advance exactly one admitted tick.
export function steerBot(map,body,p,blocked,plan,abilities){
  const x=body.x/scale,z=body.z/scale;
  // The old single 38% threshold alternated adjacent digital headings
  // on consecutive ticks. Keep a held axis through small changes of angle.
  const dx=p.x-x,dz=p.z-z,span=Math.max(Math.abs(dx),Math.abs(dz));
  // A diagonal just outside the four-unit waypoint radius can have
  // both axes inside the ordinary three-unit steering dead zone.
  const slack=p.corner || span<=3?0:3;
  let sx=p.enterX?0:Math.max(slack,(body.lookX ? .30 : .46)*span);
  let sz=p.enterZ?0:Math.max(slack,(body.lookZ ? .30 : .46)*span);
  // Dropping the smaller component can turn a clear diagonal into a
  // direct collision when skimming a counter. Check the digital line.
  if(dx && dz && (Math.abs(dx)<=sx || Math.abs(dz)<=sz)){
    const start={x,y:body.y/scale,z},step=Math.min(span,map.space.radius);
    const end={x:x+(Math.abs(dx)>sx?Math.sign(dx)*step:0),y:start.y,
      z:z+(Math.abs(dz)>sz?Math.sign(dz)*step:0)};
    if(residentPathBlocked(start,end,map.space.solids??[]))sx=sz=0;
  }
  const jump=blocked===PLATE_HZ && plan.leap && abilities?.groundJump && body.grounded;
  if(jump)body.tourJump=true;
  return {left:dx< -sx,right:dx>sx,forward:dz< -sz,backward:dz>sz,crawl:p.crawl,jump};
}

export function stepBot(body,input,plan,map,maxX,abilities,tick,blocked){
  const oldX=body.x,oldZ=body.z;
  stepPlateBody(body,input,plan,map,maxX,abilities,input.basis??null,tick);
  if(body.boardExit && body.grounded)delete body.boardExit;
  if(body.tourJump && body.grounded)delete body.tourJump;
  return oldX===body.x && oldZ===body.z ? blocked+1 : 0;
}
