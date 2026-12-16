// Local Demo drivers use exactly the registered supports. The targets below
// are analog stick aims. Only a native Gravy step can move the driver.
import {BASIS_SCALE as K,PLATE_SCALE as S,compileMovement,MOVEMENT_COMPONENTS,stepPlateBody} from './plate-movement.js';
import {feet} from './runner-forecast.js';

const plan=compileMovement(MOVEMENT_COMPONENTS.gravy);
const skill={groundJump:true,airJump:true,groundDash:true,airDash:true};
const base={rightX:K,rightZ:0,invertedPitch:false};

export function steer(dx,dz,strength=1){
  const n=K/(Math.hypot(dx,dz)||1);
  return {stick:{x:Math.round(dx*n),z:Math.round(dz*n),strength:Math.round(strength*K)}};
}

export function raceDriver(map,windowAt){
  const course=map.sharedJungle;
  const move=(r,input,tick)=>stepPlateBody(r.body,input,plan,windowAt(r.body),map.space.width*S,skill,base,tick-1,tick);
  function route({x,z,number}){
    // Follow both sides of the paired rows as the seats wrap back round.
    const side=(number>=51&&number<=92?-1:1)*(number%2?1:-1);
    const gap=38*side,bend=14*side,entry=20*side;
    const targets=[];
    if(number>=51&&number<=92){
      if(number<=90)targets.push([510+12*side,-5355+24*side]);
      targets.push([255+gap,-5174]);
    }else{
      if(z<-5670&&x<97)targets.push([220+gap,z]);
      if(z<-5600)targets.push([Math.max(120,x<97?220+gap:x),-5200]);
      else if(z<-5190)targets.push([255+gap,-5174]);
    }
    if(number>=93)targets.push([26,-4836],[224+gap,-4805]);
    if(z<-4750)targets.push([267+entry,-4734]);
    // Cross the green approach on 003, touch 004 before the double jump
    // and come down on 002. Keep the separate board edges and the falls.
    const lip=[241+(number<=2?9*side:entry),-4640];
    const turn=[68+bend,-4450],low=[12+bend,-4330],rise=[121+bend,-4040],step=[-420+entry,-3290];
    targets.push(lip,[166+bend,-4544],turn,low,rise,[61+13*side,-3925],[-154+entry,-3641],step,[-515,-3090],[-548,-2878]);
    const lane=((number+3)%9-4)*56;
    const flag=(n,dx=0,dz=0)=>[course.coins[n].x+dx,course.coins[n].z+dz];
    const gate=i=>[course.checkpoints[i].x,course.checkpoints[i].z+56];
    const approach=Math.max(-130,lane);
    targets.push([-1950,-1495+approach]);
    if(number%3===1)targets.push(flag(5),flag(6),flag(7),flag(8));
    else{
      targets.push([-3600,-1495+approach],[-4440,-680+approach],flag(0));
      if(number%3===2)targets.push(flag(1),flag(2),flag(3));
      else targets.push(flag(2,lane));
      targets.push(flag(4));
    }
    targets.push([course.checkpoints[0].x,course.checkpoints[0].z-230],gate(0));
    if(number%3===0)targets.push(flag(14),flag(15),flag(16),flag(17));
    else targets.push(flag(9),flag(11));
    targets.push(flag(12),flag(13,lane),gate(1));
    if(number%2)targets.push(flag(18),flag(19),flag(20),flag(21));
    else targets.push(flag(23),flag(24),flag(25),flag(26));
    targets.push(flag(22),gate(2),[course.exit[0],course.exit[2]+88]);
    return {targets,lip,turn,low,rise,step};
  }
  function advance(state,path,tick){
    const {targets,lip,turn,low,rise,step}=path;
    const p=feet(state.body),target=targets[state.stage]??targets.at(-1);
    const [x,z]=target,dx=x-p.x,dz=z-p.z,input=steer(dx,dz);
    if(Math.hypot(dx,dz)<18||target===lip&&p.z>=z-10||z===-3925&&p.z>=z-6)state.stage++;
    if(tick>25&&p.grounded&&state.stuck>=8){input.jump=true;state.stuck=0;}
    if(target===turn&&p.z>-4502&&p.grounded&&tick>state.last+160){state.last=tick;input.jump=true;}
    if((target===low&&p.z>=-4355||target===rise&&p.z>=-4340)&&p.grounded&&tick>state.air+180){
      state.air=tick;input.jump=true;
    }
    if(tick-state.air===8)input.jump=true;
    if(target===step&&p.z>=-3360&&p.grounded&&tick>state.last+120){state.last=tick;input.jump=true;}
    move(state,input,tick);
    state.stuck=Math.hypot(state.body.x/S-p.x,state.body.z/S-p.z)<.15?state.stuck+1:0;
  }
  return {route,move,advance};
}
