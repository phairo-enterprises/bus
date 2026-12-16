// Super Jump Ball, Mystic Cave. The five slots are authored. Their
// addresses here are explicit draft choices, absent from that source.
import {PLATE_SCALE as S,BASIS_SCALE as K,teleportBody,resetPlateMotion,restsOnSurface} from '../../plate-movement.js';
import {createHeat} from './race.js';
import {pilot} from './traffic.js';
import {stageGround,shiftOf} from './stage-ground.js';
import {portalLines} from './portal-lines.js';
import {portalRelief} from './portal-relief.js';
export const portalDraft=[
 [9,'office','training','terrace','Clerk','Training','Terrace'],
 [13,'ice-7','ice-9','ice-4','Ice','East floes','West floes'],
 [35,'departure','stern','quay','Ferry','Stern','Quay'],
 [60,'wall-4','wall-5','wall-2','Toll','Jade','Wall 2'],
 [93,'brain','nape','nose','Eyes','Nape','Nose']
];
const feet=b=>[b.x/S,b.y/S,b.z/S];
const close=(b,p,d=105)=>p&&b.grounded&&Math.abs(b.y/S-p.y)<=6&&Math.hypot(b.x/S-p.x,b.z/S-p.z)<=d;
const shifted=(map,p)=>{
 const d=shiftOf(map.ratWorld.movement,p.support);
 return d?{...p,x:p.x+d.x,y:p.y+d.y,z:p.z+d.z,hidden:!d.visible}:p;
};
const free=(room,r)=>room.open()||room.level===35&&r?.body.grounded&&r.support===room.quick().support;
function station(world,stage,[level,a,b,c,name,short,long],number,records){
 const region=world.ratWorld.ctx.blocks.get(level),door=stage.b.axis('port-'+number);
 const surface=stage.b.axis('surface-'+number);
 const room={level,number,name,region,door,surface,arrival:region.axis(a),short,long,generation:0};
 const inputs=new Map(),source=region.axis(b),second=region.axis(c);
 let next,ended=null;
 const open=()=>{
  const {objectives:o}=room.field;
  if(level===9)return o.scene.office;
  if(level===13)return ['ice-8','ice-9'].every(key=>{
   const f=o.scene.named.get(region.axis(key).support);return !f.until&&f.weight<115;
  });
  if(level===35)return o.field.sail.distance<=390;
  if(level===60)return o.scene.balances.get(region.axis('collector-site-3').id)>0;
  return o.flags.size===3;
 };
 function start(namespace){
  const seq=namespace?++room.generation:0;
  const id=(namespace??'preview')+'/port-'+number+'-'+seq;
  const field=createHeat(world,{level,id,host:'practice-neighbor-'+level,practiceOnly:true});
  const driver=field.enroll({owner:'Guest '+level,number:1,snack:level===60?1:0});
  if(!driver)throw Error('No pilot on '+level);
  room.field=field;room.driver=driver;
  if(namespace){
   if(!field.begin()||driver.phase!=='running')throw Error('Missing portal pilot '+level);
   next=pilot(portalLines[level],driver);ended=null;
  }
  stage.reflect(field.map.ratWorld.movement);
 }
 room.start=start;room.open=open;
 room.quick=()=>shifted(room.field.map,source);
 room.alternate=()=>shifted(room.field.map,second);
 start();
 const glass=portalRelief(stage,room);
 room.glass=glass;
 let oldState;
 room.step=(time,guests,namespace)=>{
  // Don't respawn a ship or restore support beneath a passenger.
  if(ended&&time-ended>=180&&!guests.length)start(namespace);
  const {driver,field}=room;
  inputs.set(driver.owner,next()??{});
  field.advance(inputs,undefined,guests);
  if(driver.phase!=='running'&&!ended){
   ended=time;
   records.push({level,time,race:field.id,phase:driver.phase,clock:field.clock,
    winner:field.order[0]??null,bank:driver.bank,count:field.taken.size});
  }
  stage.reflect(field.map.ratWorld.movement);
  const state=open(),changed=state!==oldState;
  if(changed){
   records.push({level,time,race:field.id,clock:field.clock,open:state});
   oldState=state;
  }
  if(time%4===0||ended===time||changed)glass.refresh();
 };
 return room;
}
export function mysticStage(world){
 const stage=stageGround(world,25),records=[];
 const rooms=portalDraft.map((a,i)=>station(world,stage,a,i+1,records));
 const map=stage.map();
 let namespace;
 function begin(seed,players,say,registration){
  namespace=registration.host+'/'+registration.id;
  for(const room of rooms){room.start(namespace);room.glass.refresh();}
 }
 function init(r){r.portal={number:null,credit:null,down:false,returned:0};}
 function advance(t,players){
  const load=new Map();
  for(const r of players.values())if(r.phase==='running'){
   const key=r.portal?.number;
   const loc=key?rooms[key-1].level:r.physical;
   if(!load.has(loc))load.set(loc,[]);
   load.get(loc).push(r);
  }
  for(const room of rooms)room.step(t,load.get(room.level)??[],namespace);
 }
 function near(r){
  const v=r.body,number=r.portal.number;
  if(!number){
   const room=rooms.find(q=>close(v,q.door,132));
   if(room)return {room,op:'visit',label:'Visit '+room.level+'   '+room.name};
   return null;
  }
  const room=rooms[number-1],q=room.quick(),p=room.alternate();
  if(!q.hidden&&close(v,q)&&r.support===q.support){
   if(free(room,r))return {room,op:'short',label:'Return by '+room.short};
   return {room,op:'shut',label:room.short+' closed   Try '+room.long};
  }
  if(!p.hidden&&close(v,p)&&r.support===p.support)return {room,op:'long',label:'Return by '+room.long};
  if(close(v,room.arrival))return {room,op:'back',label:'Turn back without a stamp'};
  return null;
 }
 function signal(r){
  const i=r.portal.number;
  if(!i)return;
  const room=rooms[i-1],short=room.quick(),out=room.alternate();
  const on=free(room,r);
  return {level:room.level,number:i,open:on,targets:[...(on&&!short.hidden?[short]:[]),...(!out.hidden?[out]:[])]};
 }
 function recover(r,input,say){
  const w=r.portal;w.credit=null;
  const press=input.portal&&!w.down;w.down=!!input.portal;
  if(!press)return;
  const event=near(r),v=r.body,from=feet(v);
  if(!event||event.op==='shut'){
   say(r,'portal-refused',{from,reason:event?'closed':'position',number:w.number});return;
  }
  const {op,room}=event,enter=op==='visit',n=room.number;
  const site=enter?room.arrival:room.door;
  const mark=!enter&&op!=='back';
  w.number=enter?n:null;
  if(mark){w.credit='port-'+n;w.returned++;}
  const next=enter?(room.open()?room.quick():room.alternate()):room.surface;
  const dx=next.x-site.x,dz=next.z-site.z,d=Math.max(1,Math.hypot(dx,dz));
  teleportBody(v,site.x*S,site.y*S);v.z=site.z*S;
  resetPlateMotion(v);v.vy=0;v.airDashing=false;v.airJumpSpent=false;v.airDashSpent=false;
  v.airJumpsUsed=0;v.coyote=0;v.voidTrail=null;v.inVoid=false;
  v.grounded=restsOnSurface(map,v);
  if(!v.grounded)throw Error('Missing physical doorway '+site.id);
  v.lookX=Math.round(K*dx/d);v.lookZ=Math.round(K*dz/d);
  say(r,'portal',{number:n,op,from,to:site.id,mark,other:room.field.id,clock:room.field.clock,
   open:room.open(),visitorBank:r.bank,otherBank:room.driver.bank});
  return true;
 }
 function label(r){
  const p=near(r),w=r.portal;
  const guide=r.goal.zones.size+'/10   ';
  if(p&&p.op!=='back')return guide+(p.op==='shut'?'':'MAP   ')+p.label;
  if(!w.number)return guide+'MAP at a door   Visit all five and their surface marks';
  const room=rooms[w.number-1],yes=free(room,r);
  return guide+room.level+'   '+(yes?room.short+' or '+room.long:room.long+'   '+room.short+' shut');
 }
 function doors(r){
  return rooms.map(room=>({number:room.number,level:room.level,door:room.door,
   surface:room.surface,open:room.open(),visited:r.goal.zones.has('port-'+room.number),
   outside:r.goal.zones.has('surface-'+room.number)}));
 }
 return {map,rooms,records,init,begin,advance,near,recover,label,doors,signal,
  directions:r=>signal(r)?.targets,
  get visitors(){return rooms.flatMap(({field,driver})=>[
   ...driver.phase==='running'?[driver]:[],...field.objectives.scene?.visitors??[]]);}};
}
