// The offices and their occupant exist in the same coordinate system as
// the race. The occupant has no entry, coin claim, placement or mission.
import {PLATE_SCALE as S,BASIS_SCALE,compileMovement,MOVEMENT_COMPONENTS,
 spawnPlateBody,stepPlateBody,bodyInVoid} from '../../plate-movement.js';
import {stageGround} from './stage-ground.js';
const plan=compileMovement(MOVEMENT_COMPONENTS.gravy);
const basis={rightX:BASIS_SCALE,rightZ:0,invertedPitch:false};
const skill={groundJump:true,airJump:true,groundDash:true,airDash:true};
const near=(v,p)=>v.grounded&&Math.abs(v.y/S-p.y)<1&&Math.hypot(v.x/S-p.x,v.z/S-p.z)<200;
const feet=v=>[v.x/S,v.y/S,v.z/S];
export function templeDoors(world,{assembly=false,visit=1200,stay=2480}={}){
 const stage=stageGround(world,9),{b,box,show}=stage,[x,y,z]=b.origin;
 const top=box('training-panel',-245,1695,-1260,685,110,1100,'brick');
 const under=box('crypt-panel',-17,37,2690,652,102,748,'clay',{open:true});
 const map=stage.map(),entry=b.axis('meeting-room'),desk=b.axis('office');
 const body=spawnPlateBody(entry.x,entry.y,{...map,space:{...map.space,spawnZ:entry.z}});
 const visitor={owner:'Temple clerk',level:9,body,nonRacer:true};
 const trace=[];
 let wait=visit,inside=false,stride=0,lost=false,here='meeting-room';
 function obstructed(row,players){
  const p=row.plate;
  for(const r of players.values())if(r.phase==='running'){
   const [a,b,c]=feet(r.body);
   if(a>p.minX-17&&a<p.maxX+17&&c>p.minZ-17&&c<p.maxZ+17&&b>p.floor&&b<p.floor+p.thickness+33)return true;
  }
  return false;
 }
 function position(){
  if(lost)return null;
  return near(body,entry)?'meeting-room':near(body,desk)?'office':null;
 }
 function advance(t,players){
  if(!lost){
   let input={};
   if(wait>0)wait--;
   else{
    // Same controls as the accepted office crossing and its reverse.
    if(stride<(inside?820:821))input={stick:{x:inside?1023:-1023,z:inside?-50:50,strength:1024}};
    if(++stride===839){stride=0;inside=!inside;wait=inside?stay:visit;}
   }
   stepPlateBody(body,input,plan,map,map.space.width*S,skill,basis,t-1,t);
   lost=!!body.warpSequence||bodyInVoid(map,body);
  }
  const loc=position();
  const close=(row,room)=>{if(loc===room)show(row,false);else if(!obstructed(row,players))show(row,true);};
  close(top,'office');close(under,'meeting-room');
  if(here!==loc){
   here=loc;trace.push({t,here,office:!top.visible,crypt:!under.visible,at:feet(body)});
  }
 }
 function init(r){r.goal.doors={last:feet(r.body),office:false,crypt:false};}
 function step(r,input,log,t){
  const doors=r.goal.doors;
  const current=feet(r.body),[a,b,c]=current;
  for(const [name,row,dir] of [['office',top,-1],['crypt',under,1]]){
   if(row.visible)continue;
   const p=row.plate,m=(p.minZ+p.maxZ)/2;
   if(dir*(doors.last[2]-m)<0&&dir*(c-m)>=0&&a>=p.minX&&a<=p.maxX&&b>=p.floor&&b<=p.floor+p.thickness){
    doors[name]=true;log(r,'public-passage',{via:name,at:current,occupant:here});
   }
  }
  doors.last=current;
  // A dash into the helper makes them leave early. Only a real contact
  // while waiting starts the return. The movement step still owns the trip.
  if(wait>0&&!lost&&r.body.dashTicks&&Math.hypot(body.x/S-a,body.y/S-b,body.z/S-c)<34){
   wait=0;log(r,'visitor-left',{t,here,at:current});
  }
 }
 function allow(r,k,log){
  const doors=r.goal.doors;
  if(k==='training'&&!doors.office||k==='side-vault'&&!doors.crypt){
   log(r,'closed-approach',{site:k});return false;
  }
  return true;
 }
 function label(r){
  if(r.goal.step===3)return (under.visible?'Lower door shut':'Lower door open')+
   (top.visible?'   Jump to the far rim':'   Training open');
  if(r.goal.step===4&&r.goal.ever.has('office')&&!r.goal.doors.office)
   return top.visible?'Wait for the clerk or return to the arena':'Cross the training door now';
 }
 return {map,advance,init,step,allow,label,trace,visitor,reserved:assembly,
  get visitors(){return lost?[]:[visitor];},get office(){return !top.visible;},get crypt(){return !under.visible;}};
}
