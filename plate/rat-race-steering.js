// Local drivers use exactly the registered supports. The targets below
// are analog stick aims. Only a native Gravy step can move the driver.
import {BASIS_SCALE as K,PLATE_SCALE as S,WORLD_DASH_SPEED,WORLD_TOP_SPEED,compileMovement,MOVEMENT_COMPONENTS,stepPlateBody} from './plate-movement.js';
import {galleryTurns} from './rat-course/level-one-lines.js';
import {feet} from './runner-forecast.js';

const plan=compileMovement(MOVEMENT_COMPONENTS.gravy);
const skill={groundJump:true,airJump:true,groundDash:true,airDash:true};
const base={rightX:K,rightZ:0,invertedPitch:false};

export function steer(dx,dz,strength=1){
  const n=K/(Math.hypot(dx,dz)||1);
  return {stick:{x:Math.round(dx*n),z:Math.round(dz*n),strength:Math.round(strength*K)}};
}

// Resolve the aim in the same axes that stickHeading will use. The view
// belongs to the player even when the next input comes from the bot.
function aim(dx,dz,basis,strength=1){
  if(!dx&&!dz)return {};
  if(!basis)return steer(dx,dz,strength);
  const {rightX=K,rightZ=0,invertedPitch}=basis;
  return steer(dx*rightX+dz*rightZ,(dz*rightX-dx*rightZ)*(invertedPitch?-1:1),strength);
}

// A player can hand back an already paid boost. Ease the stick ahead
// of a sharp bend and let the native gearbox spend the remaining speed.
function turnStrength(state,dx,dz,target,next){
  if((state.body.motion?.speed??0)<WORLD_DASH_SPEED||Math.hypot(dx,dz)>=560)return 1;
  const x=next?.[0]??state.line?.[1]?.x,z=next?.[1]??state.line?.[1]?.z;
  if(x==null||z==null)return 1;
  const u=x-target[0],v=z-target[1];
  return dx*u+dz*v<.87*Math.hypot(dx,dz)*Math.hypot(u,v)?
    (WORLD_DASH_SPEED-1)/WORLD_TOP_SPEED:1;
}

export function raceDriver(map,windowAt){
  const course=map.sharedJungle;
  function move(r,input,tick,basis,reading){
    const axes=basis??base,frame=tick-1;
    if(reading){
      reading.frame=frame;reading.worldTick=tick;
      reading.rightX=axes.rightX;reading.rightZ=axes.rightZ;reading.invertedPitch=axes.invertedPitch;
    }
    return stepPlateBody(r.body,input,plan,windowAt(r.body),map.space.width*S,skill,axes,frame,tick);
  }
  function route({z,number}){
    const side=number%2?1:-1,bend=14*side,entry=20*side;
    const targets=number>12?galleryTurns(course.lineup,number):[];
    if(number>12)targets.push([267,-4734]);
    else{
      if(z<-5190)targets.push([255+38*side,-5174]);
      if(z<-4750)targets.push([267+entry,-4734]);
    }
    // Cross the green approach on 003, touch 004 before the double jump
    // and come down on 002. Keep the separate board edges and the falls.
    const board=targets.length;
    const lip=[241+(number<=2?9*side:entry),-4640];
    const turn=[68+bend,-4450],low=[12+bend,-4330],rise=[121+bend,-4040],step=[-420+entry,-3290];
    targets.push(lip,[166+bend,-4544],turn,low,rise,[61+13*side,-3925],[-154+entry,-3641],step,[-515,-3090],[-548,-2878]);
    return {targets,lip,turn,low,rise,step,board,first:targets.length};
  }

  // When a line is blocked or control returns, compare a short sequence
  // of ordinary stick inputs on copies, including the pending blend.
  // Only the winning input is offered to the live heat.
  function compare(state,target,tick,basis,blocked,strength){
    const p=feet(state.body),[x,z]=target,dx=x-p.x,dz=z-p.z;
    const radius=map.space.radius,span=blocked?Math.ceil(2*plan.leap/plan.gravity)+6:18;
    let best=Infinity,choice;
    function tryLine(u,v,jump=false){
      const test={body:structuredClone(state.body)},input=aim(u,v,basis,strength);
      let closest=Infinity;
      for(let i=0;i<span;i++){
        move(test,i===0&&jump?{...input,jump:true}:input,tick+i,basis);
        closest=Math.min(closest,Math.hypot(test.body.x/S-x,test.body.z/S-z));
      }
      const b=feet(test.body),lost=Math.max(0,b.y-p.y-2*radius);
      const score=(closest+Math.hypot(b.x-x,b.z-z))/2+lost+
        (blocked?Math.max(0,radius-Math.hypot(p.x-b.x,p.z-b.z)):0);
      if(score<best){best=score;choice={u,v,jump};}
    }
    tryLine(dx,dz);
    tryLine(dx-dz/2,dz+dx/2);
    tryLine(dx+dz/2,dz-dx/2);
    if(blocked){
      if(p.grounded)tryLine(dx,dz,true);
      tryLine(-dz,dx);
      tryLine(dz,-dx);
    }
    state.choice={...choice,target,until:tick+6};
  }
  function intent(state,path,tick,basis){
    const {targets,lip,turn,low,rise,step}=path;
    const p=feet(state.body),target=targets[state.stage]??targets.at(-1);
    const [x,z]=target,dx=x-p.x,dz=z-p.z;
    const strength=turnStrength(state,dx,dz,target,targets[state.stage+1]);
    const blocked=p.grounded&&tick>25&&state.stuck>=8;
    if(state.choice&&(state.choice.target!==target||tick>=state.choice.until))state.choice=null;
    if(windowAt&&!state.choice&&(state.resume||blocked||path.from&&state.newLeg)){
      compare(state,target,tick,basis,blocked,strength);
      state.resume=state.newLeg=false;
    }
    const choice=state.choice;
    const input=aim(choice?.u??dx,choice?.v??dz,basis,strength);
    // Leave the board aims soon enough to carry the full arc over the step.
    // The narrower finish and coin approaches need a closer aim.
    const tolerance=state.stage>=path.first?8:state.stage>=path.board?18:15;
    if(Math.hypot(dx,dz)<tolerance||target===lip&&p.z>=z-10||z===-3925&&p.z>=z-6)state.stage++;
    if(blocked){
      if(!choice||choice.jump)input.jump=true;
      state.stuck=0;
    }
    if(target===turn&&p.z>-4502&&p.grounded&&tick>state.last+160){state.last=tick;input.jump=true;}
    if((target===low&&p.z>=-4355||target===rise&&p.z>=-4340)&&p.grounded&&tick>state.air+180){
      state.air=tick;input.jump=true;
    }
    if(path.jump&&p.grounded&&tick>state.air+180){
      const {from,to}=path,u=to.x-from.x,v=to.z-from.z;
      const along=((p.x-from.x)*u+(p.z-from.z)*v)/Math.hypot(u,v);
      if(along>=2*map.space.radius){state.air=tick;input.jump=true;}
    }
    if(tick-state.air===8)input.jump=true;
    if(target===step&&p.z>=-3360&&p.grounded&&tick>state.last+120){state.last=tick;input.jump=true;}
    return input;
  }
  function observe(state,p){
    state.stuck=Math.hypot(state.body.x/S-p.x,state.body.z/S-p.z)<.15?state.stuck+1:0;
  }
  function advance(state,path,tick){
    const p=feet(state.body);
    move(state,intent(state,path,tick),tick);
    observe(state,p);
  }
  // Stand on the block without carrying a downhill roll into the next rider.
  function approachSeat(body,seat,basis){
    const p=feet(body),dx=seat.x-p.x,dz=seat.z-p.z,d=Math.hypot(dx,dz);
    if(d<=13)return {};
    const input=aim(dx,dz,basis,.76);
    if(d<40)input.crawl=true;
    return input;
  }
  return {approachSeat,route,move,advance,intent,observe,aim};
}
