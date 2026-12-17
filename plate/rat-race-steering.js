// Local drivers use exactly the registered supports. The targets below
// are analog stick aims. Only a native Gravy step can move the driver.
import {BASIS_SCALE as K,PLATE_SCALE as S,compileMovement,MOVEMENT_COMPONENTS,stepPlateBody} from './plate-movement.js';
import {galleryTurns,levelOneLines} from './rat-course/level-one-lines.js';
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
function aim(dx,dz,basis){
  if(!basis)return steer(dx,dz);
  const {rightX=K,rightZ=0,invertedPitch}=basis;
  return steer(dx*rightX+dz*rightZ,(dz*rightX-dx*rightZ)*(invertedPitch?-1:1));
}

export function raceDriver(map,windowAt){
  const course=map.sharedJungle;
  const move=(r,input,tick)=>stepPlateBody(r.body,input,plan,windowAt(r.body),map.space.width*S,skill,base,tick-1,tick);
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
    const first=targets.length;
    const sites=map.ratWorld.courses[0].sites;
    const cut=number%5===0;
    const follow=key=>{for(const id of levelOneLines[key]){
      const pos=sites[id],reverse=key==='return';
      // Keep the two directions on opposite sides through the second
      // wicket. The return path turns back on the flat pad after crossing.
      if(id==='south')targets.push([pos.x+(reverse?-42:26),pos.z]);
      else if(id==='second-gold'){
        const x=pos.x,z=pos.z;
        if(reverse)targets.push([x-22,z+120],[x-22,z-85],[x-12,z-140],[x+22,z-118]);
        else targets.push([x+22,z-174]);
        targets.push([x+22,z+36]);
      }else targets.push([pos.x,pos.z]);
    }};
    follow(['inside','fern','bank','bank'][number%4]);
    if(cut){follow('cut');follow('return');}
    else follow('canopy');
    follow(number%2?'final':'outer');
    targets.push([course.exit[0],course.exit[2]+88]);
    return {targets,lip,turn,low,rise,step,board,first,cut};
  }
  function intent(state,path,tick,basis){
    const {targets,lip,turn,low,rise,step}=path;
    const p=feet(state.body),target=targets[state.stage]??targets.at(-1);
    const [x,z]=target,dx=x-p.x,dz=z-p.z,input=aim(dx,dz,basis);
    // Leave the board aims soon enough to carry the full arc over the step.
    // The narrower finish and coin approaches need a closer aim.
    const tolerance=state.stage>=path.first?8:state.stage>=path.board?18:15;
    if(Math.hypot(dx,dz)<tolerance||target===lip&&p.z>=z-10||z===-3925&&p.z>=z-6)state.stage++;
    if(tick>25&&p.grounded&&state.stuck>=8){input.jump=true;state.stuck=0;}
    if(target===turn&&p.z>-4502&&p.grounded&&tick>state.last+160){state.last=tick;input.jump=true;}
    if((target===low&&p.z>=-4355||target===rise&&p.z>=-4340)&&p.grounded&&tick>state.air+180){
      state.air=tick;input.jump=true;
    }
    if(path.cut&&p.z>=11400&&p.z<11430&&p.grounded&&tick>state.air+180){state.air=tick;input.jump=true;}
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
  return {route,move,advance,intent,observe};
}
