import {PLATE_HZ} from './plate-movement.js';
import {avatarRadius} from './plate-camera.js';
import {eyeHeading} from './avatar-eye.js';
import {nearestSurface} from './demo-target.js';

// The four stands are in registered World coordinates (positive Y down).
// The eye stays on the stand, independent of the direction of a button press.
export const stands=[
  ['tee','Starting T',[225,-850,-6020],[291,-255,-6510]],
  ['rows','Upper rows',[150,-750,-5700],[100,-106,-6100]],
  ['slope','Lower rows',[242,-570,-5070],[145,54,-5500]],
  ['turn','Last turn',[221,-437,-4590],[238,221,-4895]]
];
export const demoLenses=[
  ['auto','Auto'],['orbit','Orbit'],['sky','Sky'],['first','First person'],
  ['follow','Third person'],['shoulder','Shoulder'],['close','Close'],['wide','Wide']
];
const point=([x,y,z])=>({x,y,z});
// Low, fixed views from opposite ends of each section. Prefer a position
// behind the actual bearing. A sideways glance cannot reverse a shot.
const anglesBySection=[
  [[563,-394,-6434],[326,-475,-6704]],
  [[0,-316,-6640],[20,-130,-5498]],
  [[2,-94,-5830],[120,-145,-5090]],
  [[36,15,-5366],[313,189,-4650]]
];
function bearing(section,end,a){
  const [x,,z]=anglesBySection[section][end],dx=x-a.x,dz=z-a.z;
  return ((a.lookX||0)*dx+(a.lookZ||0)*dz)/(1024*Math.hypot(dx,dz)||1);
}
const rear=(i,a)=>bearing(i,1,a)<bearing(i,0,a)?1:0;
const gates=[-6472,-5660,-5116];
// The landing and the T share Z. A ground-level return uses the rows
// stand. Reserve the opening stand for the upper stem and first descent.
const site=({x,z})=>Math.max(x<312?1:0,gates.filter(g=>z>=g).length);
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const centre=a=>[a.x,a.y-avatarRadius,a.z];
const angles=(eye,target)=>{
  const x=eye.x-target.x,y=target.y-eye.y,z=eye.z-target.z;
  return {yaw:Math.atan2(x,z),pitch:Math.atan2(y,Math.hypot(x,z)),arm:Math.hypot(x,y,z)};
};
const freeView=new Set(['auto','sky','orbit',...stands.map(s=>s[0])]);

// A manual orbit owns its bearing until another selection. Only shorten the
// arm at a real obstruction between the eye and the subject, never the body.
function around(at,{yaw,pitch,arm}){
  const c=Math.cos(pitch),dir=[Math.sin(yaw)*c,-Math.sin(pitch),Math.cos(yaw)*c];
  const block=nearestSurface(at,dir,arm);
  const reach=block?Math.max(1,block.depth-1):arm;
  return point(at.map((v,i)=>v+dir[i]*reach));
}

export function createDemoCamera(){
  let lens='auto',index,end=0,subject,last,changed,aim,previous,turn,offsetX=0,offsetY=0;
  const selection=()=>lens;
  function select(id){
    if(!demoLenses.some(([key])=>key===id)&&!stands.some(([key])=>key===id))return false;
    lens=id;offsetX=offsetY=0;
    if(id==='orbit'||id==='sky'){
      turn=previous?angles(previous.eye,previous.target):{yaw:0,pitch:.38,arm:450};
      if(id==='sky')turn={yaw:turn.yaw,pitch:1.51,arm:850};
    }
    if(id==='auto')subject=null;
    return true;
  }
  function rotate(dx,dy){
    if(!Number.isFinite(dx+dy)||(!dx&&!dy))return;
    if(freeView.has(lens)){
      if(lens!=='orbit'&&lens!=='sky')select('orbit');
      turn.yaw-=dx*.0038;
      turn.pitch=clamp(turn.pitch+dy*.0034,-1.51,1.535);
    }else{
      offsetX-=dx*.0038;
      offsetY=clamp(offsetY+dy*.0034,-1.3,1.3);
    }
  }
  function frame(actor,tick,automatic){
    // Start a manual orbit at the actual racing camera, including a drag
    // on the very first frame. A fixed lens remains a deliberate selection.
    if(lens==='auto'&&automatic?.shot){
      previous=automatic.shot;subject=null;
      return automatic;
    }
    const at=centre(actor),fresh=last===undefined||subject!==actor.id||tick<last;
    if(fresh){
      index=site(actor);end=rear(index,actor);
      aim=at;changed=last=tick;subject=actor.id;
    }
    const mix=1-Math.exp(-(tick-last)/20);
    aim=aim.map((v,i)=>v+(at[i]-v)*mix);
    last=tick;
    if(!freeView.has(lens)){
      const shoulder=lens==='shoulder';
      return {view:shoulder?'follow':lens,zoom:lens==='first'?5:1,
        yaw:eyeHeading(actor)+Math.PI+offsetX,pitch:(lens==='first'||shoulder?0:.26)+offsetY,
        sightline:shoulder?'shoulder':'elevated',name:demoLenses.find(([key])=>key===lens)[1]};
    }
    if(lens==='sky'||lens==='orbit'){
      previous={id:'demo/'+lens,name:lens==='sky'?'Sky':'Orbit',eye:around(at,turn),
        target:point(at),adjustable:false};
    }else{
      const auto=lens==='auto';
      if(auto&&tick-changed>=2*PLATE_HZ){
        const next=site(actor);
        const passed=next>index ? actor.z>=gates[index]+10 || (index===0 && actor.x<312 && actor.z>=-6521)
          : next<index && (actor.z<=gates[index-1]-42 && (next!==0 || actor.x>=355));
        if(passed){index=next;end=rear(index,actor);changed=tick;}
        else if(bearing(index,end,actor)>.48 && bearing(index,1-end,actor)<-.30){
          end=1-end;changed=tick;
        }
      }
      const [id,name,eye,target]=auto?stands[index]:stands.find(([key])=>key===lens);
      previous={id:'demo/'+id+(auto?'/'+end:''),name,stand:true,adjustable:false,
        eye:point(auto?anglesBySection[index][end]:eye),target:point(auto?aim:target)};
    }
    return {view:'director',zoom:1,shot:previous,name:previous.name};
  }
  function restore(value){
    if(!value||!select(value.lens))return;
    if(Number.isFinite(value.offsetX+value.offsetY)){offsetX=value.offsetX;offsetY=value.offsetY;}
    const t=value.turn;
    if(turn&&t&&Number.isFinite(t.yaw+t.pitch+t.arm)&&t.arm>0)turn=t;
    if(lens==='auto'&&stands[value.index]&&Array.isArray(value.aim)&&value.aim.length===3&&
        value.aim.every(Number.isFinite)&&Number.isSafeInteger(value.last)&&Number.isSafeInteger(value.changed)){
      ({subject,last,index,aim,changed}=value);end=value.end===1?1:0;
    }
  }
  return {selection,select,rotate,frame,restore,
    snapshot:()=>({lens,turn,offsetX,offsetY,subject,last,index,end,aim,changed})};
}
