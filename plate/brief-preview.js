// Ephemeral exercise bindings. MAX owns movement, time, geometry and custody.
import {court} from './arcade-court.js';
import {createPlateGame} from './plate-runtime.js';
import {PLATE_HZ,BASIS_SCALE} from './plate-movement.js';
import {sharedJungleWorld} from './shared-jungle-world.js';
import {openCustody,handoffCustody} from './dire-custody.js';
import {workshopPackage,resolveWorkshopPackage} from './workshop-package.js';
import {expandWorkshopParts} from './workshop-parts.js';
import {composeWorkshop} from './plate-workshop.js';
import {studioId,readStudioSource,sourceDigest} from './max-studio.js';
import {readBriefTurn,readBriefReply,readEdits} from './brief-wire.js';

export const cellsAt={W:[192,320],E:[448,320],N:[320,128],NW:[192,128],NE:[448,128],SW:[64,320],SE:[576,320]};
export const paint={food:0xffb659,water:0x4ac7ff,tape:0xe7e8cc,wheel:0xd4a3ff,battery:0xe7da4a,passenger:0x93efac};
export const keyLabels=Object.freeze({left:'Left',right:'Right',forward:'Forward',backward:'Backward',
  stop:'Stop',pick:'Pick up',stow:'Stow',seat:'Seat passenger',depart:'Depart'});
const [width,depth]=[640,448],dock=[320,320],reach=31,holdTicks=32;
const box=(x,y,z,w,h,d,color)=>({asset:'shape/box',x,y,z,turn:0,size:[w,h,d],color});
const orb=(x,y,z,w,h,d,color)=>({asset:'shape/sphere',x,y,z,turn:0,size:[w,h,d],color});
const title=id=>id[0].toUpperCase()+id.slice(1);
const cost=list=>list.reduce((n,p)=>n+p.blocks,0);

// The human sees each placement and rule before a Workshop packet exists.
export function inspectEdits(request,reply){
  const turn=readBriefTurn(request),response=readBriefReply(reply,turn);
  const plan=readEdits(turn,response.edits);
  const lines=['Empty plate → private fork · No save or sharing',
    '+ Clock '+plan.seconds+' s · Carry '+plan.carry+' blocks · Stride '+plan.stride,
    '+ Van south · Trunk '+plan.trunk+' · '+plan.seats+' seat · Racks '+plan.racks,
    '+ Depart with passenger, '+plan.wanted.join(' and '),
    ...plan.placements.map(p=>'+ '+title(p.id)+' · '+p.blocks+(p.blocks===1?' block':' blocks')+' · '+p.cell+' ('+cellsAt[p.cell].join(', ')+')')];
  const digest=sourceDigest([turn,response]);
  return {lines,digest};
}

export function approveFork(request,reply,digest){
  const turn=readBriefTurn(request),checked=inspectEdits(turn,reply);
  if(checked.digest!==digest)throw Error('Review the latest revision.');
  const plan=readEdits(turn,reply.edits);
  const root=workshopPackage({schema:1,id:'source-'+turn.project,name:'Empty private plate',items:[],placements:[]});
  const document={schema:1,id:'fork-'+studioId(),name:'Depot exercise',items:[],placements:[]};
  const place=(id,x,z,...parts)=>{
    document.items.push({id,name:title(id),parts});
    document.placements.push({id,item:id,x,y:0,z,turn:0});
  };
  // Original Workshop primitives only. Height is measured from the court.
  place('floor',0,0,box(0,0,0,width,16,depth,0x415c6a));
  const offset=plan.racks==='near'?0:-32;
  for(const [i,x] of [256,384].entries()){
    const parts=[box(-16,44,-48,32,44,96,0x885d47)];
    for(const z of [-42,-12,18])parts.push(box(-13,50,z,26,6,24,i?0xcd915a:0xdda260));
    place('shelf-'+i,x,224+offset,...parts);
  }
  place('van',320,383,box(-66,28,-28,132,23,56,0x2a9e9c),box(15,52,-26,42,24,52,0x8cddd2),
    box(22,49,-27,31,16,2,0x203546),box(-61,31,-26,68,3,52,0x142c39),
    ...[-41,42].flatMap(x=>[-29,29].map(z=>orb(x,0,z,28,28,12,0x152532))));
  for(const item of plan.placements){
    const [x,z]=cellsAt[item.cell],color=paint[item.id];
    if(item.id==='passenger')place(item.id,x,z,orb(0,0,0,27,29,27,color),orb(0,28,0,18,18,18,0xfae1be));
    else if(item.id==='wheel')place(item.id,x,z,orb(0,0,0,38,30,18,color),orb(0,9,5,15,13,14,0x384360));
    else place(item.id,x,z,box(-13,16,-12,26,16,24,color),box(-3,17,-12,6,1,24,0xfffff0));
  }
  const packet=workshopPackage(document,1,root.source);
  const parts=expandWorkshopParts(resolveWorkshopPackage(packet));
  const blocks=parts.filter(p=>!plan.placements.some(({id})=>p.placement===id));
  const base={places:[],signature:'private',space:{minX:0,width,minZ:0,maxZ:depth,plates:[],solids:[]}};
  const layout=composeWorkshop(base,blocks,null,[],sourceDigest(blocks));
  const movement=readStudioSource(JSON.stringify({id:'depot-stride',name:'Depot stride',
    script:[['stride',plan.stride],['gravity',3]]}));
  const map={id:document.id,name:document.name,campaign:'Studio',worldLayout:layout,
    platforms:[[0,court.floor,width]],spawn:[dock[0],court.floor],exit:null,next:null,
    space:{...layout.space,spawnZ:dock[1],floor:court.floor,radius:12,gravityFluid:{bottom:court.floor+80}}};
  return {packet,plan,movement,map,parts,digest:sourceDigest([packet,plan,movement,map,parts])};
}

export function startPreview(fork,{frame,cancel,render}){
  const {packet,plan,movement,map,digest}=fork;
  if(sourceDigest([packet,plan,movement,map,fork.parts])!==digest)throw Error('The approved fork changed.');
  resolveWorkshopPackage(packet);
  const rows=plan.placements.map(({id,cell,blocks})=>{
    const seat=id==='passenger',recipient=seat?'van-seat':'van-trunk';
    const custody=openCustody({id:packet.source.id+'-'+id,payloadId:id,space:'simulated',
      kind:'physical-payload',sender:'shelf-'+cell,carrier:'player',recipient});
    return {id,cell,blocks,seat,custody};
  });
  let phase='ready',ticks=0,held,actor,message='Walk to a marker and choose Pick up.',result,game;
  const total=plan.seconds*PLATE_HZ;
  const near=([x,z])=>actor?.grounded && Math.hypot(actor.x-x,actor.z-z)<=reach && Math.abs(actor.y-court.floor)<2;
  const hand=()=>rows.filter(r=>r.custody.status==='in-transit');
  const delivered=()=>rows.filter(r=>r.custody.status==='delivered');
  const floorItems=()=>rows.filter(r=>r.custody.status==='open');
  const vehicle=()=>delivered().filter(r=>!r.seat);
  const seatCount=()=>delivered().filter(r=>r.seat).length;
  function state(){
    const open=floorItems(),within=open.find(r=>near(cellsAt[r.cell]));
    return {phase,ticks,remaining:Math.ceil((total-ticks)/PLATE_HZ),actor:actor&&{x:actor.x,y:actor.y,z:actor.z},
      near:within?.id??(near(dock)?'van':null),hand:hand().map(r=>r.id),load:cost(hand()),used:cost(vehicle()),
      trunk:vehicle().map(r=>r.id),seats:seatCount(),floor:open.map(r=>r.id),message,result:result&&{...result}};
  }
  const paint=()=>{if(phase!=='closed')render(state());};
  function stop(){
    game.clearInput();held=null;
  }
  function finish(reason){
    stop();game.setPaused(true);phase='complete';
    const missing=['passenger',...plan.wanted].filter(id=>!delivered().some(r=>r.id===id));
    result={reason,passed:!missing.length,missing:missing.join(', '),ticks};
    message=(reason==='time'?'Time up. ':'Departed. ')+(result.passed?'All required deliveries confirmed.':'Missing '+result.missing+'.');
  }
  function changed(current){
    if(phase!=='playing')return;
    actor=current.actor;
    if(ticks===total)finish('time');
    paint();
  }
  function admit(source,body,tick){
    if(phase!=='playing'||source!==map||tick>total)return false;
    ticks=tick;
    if(held && tick>held.until)stop();
    return true;
  }
  game=createPlateGame(null,{maps:[map],cameraBasis:()=>({rightX:BASIS_SCALE,rightZ:0}),
    sharedJungleGround:sharedJungleWorld,requestFrame:frame,cancelFrame:cancel,onChange:changed,admitLocalStep:admit});
  function begin(){
    if(phase!=='ready')throw Error('Discard this visit before starting over.');
    game.start({mapId:map.id,mode:'play'});
    if(game.getState().mapId!==map.id||!game.setMovement(movement))throw Error('Private plate unavailable.');
    actor=game.getState().actor;phase='playing';paint();
  }
  function handoff(row,to){
    row.custody=handoffCustody(row.custody,{from:row.custody.holder,to,payloadId:row.id,intact:true,receivedAt:ticks});
  }
  function control(key){
    if(phase!=='playing'||!Object.hasOwn(keyLabels,key))return;
    stop();
    if(['left','right','forward','backward'].includes(key)){
      held={action:key,until:ticks+holdTicks};game.press(key,true);
      message=keyLabels[key]+' · '+holdTicks+' ticks';
    }else if(key==='stop')message='Stopped.';
    else if(key==='pick'){
      const item=floorItems().find(r=>near(cellsAt[r.cell]));
      if(!item)message='Walk closer to an item.';
      else if(cost(hand())+item.blocks>plan.carry)message='Carry limit reached.';
      else{handoff(item,'player');message='Picked up '+item.id+'.';}
    }else if(!near(dock))message='Return to the van.';
    else if(key==='depart')finish('departure');
    else{
      const seat=key==='seat',items=hand().filter(r=>r.seat===seat);
      if(!items.length)message=seat?'Carry a passenger to the seat.':'Only supplies go in the trunk.';
      else if(seat && seatCount()+items.length>plan.seats)message='No unused seat.';
      else if(!seat && cost(vehicle())+cost(items)>plan.trunk)message='Trunk limit reached. Items remain in hand.';
      else{
        for(const item of items)handoff(item,item.custody.recipient);
        message=seat?'Passenger seated.':'Stowed '+items.map(r=>r.id).join(', ')+'.';
      }
    }
    paint();
  }
  function pause(){
    if(phase!=='playing')return;
    stop();phase='paused';game.setPaused(true);message='Paused. Resume when ready.';paint();
  }
  function resume(){
    if(phase!=='paused')return;
    phase='playing';game.setPaused(false);message='Resumed.';paint();
  }
  function close(){
    if(phase==='closed')return;
    phase='closed';stop();game.destroy();
  }
  return {begin,control,pause,resume,close,state,
    receipts:()=>rows.map(r=>structuredClone(r.custody))};
}
