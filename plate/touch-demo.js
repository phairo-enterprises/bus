import {PLATE_HZ} from './plate-movement.js';
import {createRaceOpening,raceView} from './rat-race-opening.js';
import {createDemoCamera} from './demo-camera.js';
import {createDemoTraffic} from './demo-traffic.js';
import {createDemoCommands} from './demo-commands.js';
import {pickWalk} from './demo-target.js';
import {canPointAtWorld} from './look-lock.js';
import {createPinMapFrame} from './pin-map-frame.js';
import {minimapPins} from './minimap-pins.js';

const make=(tag,cls)=>Object.assign(document.createElement(tag),{className:cls});
const write=(node,text)=>{if(node.textContent!==text)node.textContent=text;};
const attr=(node,key,value)=>{if(node.dataset[key]!==value)node.dataset[key]=value;};
const direction={1:'←',2:'→',4:'↑',8:'↓'};
const offset=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;

// The marker is the reverse of the touch ray, in the current scene viewport.
// Never put a target behind the lens at a screen edge.
export function locateTarget(basis,p){
  if(!basis||!p)return;
  const v=offset({x:p.x,y:-p.y,z:p.z},basis.eye);
  const depth=dot(v,basis.forward),q=basis.projection;
  if(depth<=0)return;
  const x=(1-q.offsetX+dot(v,basis.right)*q.x/depth)/2;
  const y=(1+q.offsetY-dot(v,basis.up)*q.y/depth)/2;
  if(x>=0&&x<=1&&y>=0&&y<=1)return {x,y};
}

// The resident World, live inputs, ticket clocks and files never enter this
// simulation. Render the very same stage and use the existing visibility pass.
export function createTouchDemo({root,canvas,renderer,local,deck,leave,canPlay,present,keepCheckpoint,orbitCar,
  observationMap,paintObservationPanes,palette,reducedMotion,createRace}){
  const hud=make('div','demo-caption'),name=make('strong','demo-name'),role=make('span','demo-role');
  const task=make('div','demo-task'),route=make('div','demo-route'),lens=make('div','demo-lens');
  const mark=make('div','demo-spot'),reward=make('div','demo-proof');
  const heading=make('div','demo-heading');
  heading.append(name,role);hud.append(heading,task,route);
  mark.setAttribute('aria-hidden','true');
  reward.setAttribute('role','status');
  let traffic,camera,commands,previous,carry=0,gesture,prepare,signature,viewport;
  let heat,opening;
  let wake=true,panesChanged=true,timeout,held=false;
  const ready=()=>!!traffic&&canPlay();
  function layout(){
    const split=commands.split;
    attr(root,'viewLayout',split?'demo-map':'projection');
    attr(root,'cinematicProjection',String(!split));
    attr(root,'dockOff','false');
    attr(root,'demoView',split?'split':'full');
  }
  function celebrate(proof){
    if(!proof.ok||proof.official||proof.charged!==0)return;
    clearTimeout(timeout);
    const label=make('strong','demo-winner');
    write(label,commands.displayName(traffic.status().id)+' · '+proof.count);
    reward.replaceChildren(label);
    reward.toggleAttribute('data-still',reducedMotion.matches);
    for(let i=0;i<36;i++){
      const flake=make('i','');
      flake.style.setProperty('--dx',((i*97)%101-50)+'vw');
      flake.style.setProperty('--dy',((i*7)%13+6)*(i%2?-1:1)+'vh');
      flake.style.setProperty('--delay',((i*31)%390)+'ms');
      flake.style.setProperty('--turn',((i*101)%600-300)+'deg');
      reward.append(flake);
    }
    timeout=setTimeout(()=>reward.replaceChildren(),3800);
  }
  function caption(){
    if(!traffic)return;
    if(heat){write(name,'');write(role,'');write(task,'');write(route,'');return;}
    const a=traffic.status(),paused=traffic.paused;
    // While paused, show the accepted order even during the short return
    // to the last junction. Keep the actual movement key and live leg intact.
    const order=paused&&!!traffic.pin()&&['Go here','Stand watch'].includes(a.taskName);
    const place=order?a.path[0]:a.goal,travel=!order&&a.activity==='Ready'||a.blocked?'':' → '+place;
    write(name,commands.displayName(a.id));
    write(role,a.control?'Directing':'');
    write(task,(paused?'Paused · ':'')+(!order&&direction[a.key]?direction[a.key]+' ':'')+(order?a.taskName:a.activity)+travel);
    write(route,a.blocked??commands.caption(a));
    const key=[a.id,a.activity,a.taskName,!!a.key,a.mark?.witness,a.mark?.proved,a.control,paused].join('/');
    if(key!==signature){signature=key;deck.refresh();}
  }
  let savedTick=-1,savedPoint=-1;
  function save(){
    if(!traffic||!root.demoSlot)return;
    // Limit attempts even when storage is full or has been revoked.
    savedTick=(heat??traffic).clock;savedPoint=traffic.status().checkpoint.tick;
    root.demoSlot.write({traffic:traffic.snapshot(),camera:camera.snapshot(),display:commands.snapshot(),
      ...(createRace?{race:heat?.snapshot?.()??(heat?true:false)}:{})});
  }
  window.addEventListener('pagehide',save);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)save();});
  // A confirmed car visit can outlast a Wi-Fi drop or a background pause.
  // Remember only the save decision, never a pose, permission or live status.
  let keepVisit=false;
  document.addEventListener('max-car-state',()=>{
    if(traffic && keepCheckpoint?.())keepVisit=true;
  });
  function releaseHeat(){
    if(!heat)return;
    heat=null;opening?.hide();signature=null;previous=null;carry=0;wake=panesChanged=true;
  }
  function change(){
    if(!traffic)return;
    if(heat && !['main','camera','stands'].includes(commands.page))releaseHeat();
    if(held!==traffic.paused){held=traffic.paused;previous=null;}
    signature=null;wake=true;panesChanged=true;
    if(heat)deck.refresh();
    layout();caption();save();
  }
  function context(){
    return {id:'arcade',inputContext:'touch-demo',keys:[],demo:commands.face(),blocked:!canPlay()};
  }
  function start({fresh=false}={}){
    if(traffic)return true;
    const state=local();
    let prior=!fresh&&root.demoSlot?.read();
    if(prior){
      try{
        const checkpoint=prior.traffic;
        traffic=createDemoTraffic(state.map,checkpoint.seed,{checkpoint});
      }catch{prior=null;}
    }
    traffic??=createDemoTraffic(state.map,crypto.getRandomValues(new Uint32Array(1))[0]);
    camera=createDemoCamera();
    commands=createDemoCommands(traffic,camera,{change,exit,celebrate,
      hasActivePins:()=>minimapPins.forMap(state.mapId).some(pin=>pin.enabled!==false)});
    camera.restore(prior?.camera);
    commands.restore(prior?.display);
    // Keep a paused tour, explicit lens, map or player order in place.
    // Older unattended title visits can open the race on their next entry.
    const idle=!traffic.paused&&!traffic.status().control&&!traffic.pin()&&!traffic.status().queued.length&&
      !commands.split&&camera.selection()==='auto';
    if(createRace && prior?.race!==false && (!prior || prior.race || idle)){
      heat=createRace(state.map,prior?.race);
      if(heat)opening??=createRaceOpening(root);
    }
    keepVisit=Boolean(keepCheckpoint?.());
    previous=null;carry=0;gesture=null;held=traffic.paused;wake=true;signature=null;panesChanged=true;
    attr(root,'demo','true');
    root.append(hud,lens,mark,reward);
    mark.hidden=true;
    renderer.clearAvatarHud?.();
    layout();save();
    return true;
  }
  function exit(){
    if(!traffic)return;
    clearTimeout(timeout);
    if(keepVisit || keepCheckpoint?.())save();
    else root.demoSlot?.clear();
    keepVisit=false;
    releaseHeat();
    ObservationMap.clearBackdrop(canvas);
    traffic=camera=commands=gesture=previous=prepare=null;
    hud.remove();lens.remove();mark.remove();reward.replaceChildren();reward.remove();
    window.MAXBumper?.tourMouse?.(false);
    delete root.dataset.demo;delete root.dataset.demoView;
    delete root.dataset.cinematicProjection;delete root.dataset.viewLayout;
    renderer.setCinematic(false);
    renderer.resetView();
    ObservationMap.hide(observationMap,true);
    leave();
  }
  function surface(){
    return root.querySelector('.plate-world-fallback:not([hidden])')??canvas;
  }
  function press(e){
    if(!ready()||e.button!==0)return;
    const node=surface();
    const onScene=e.target===node||e.target===canvas;
    // Use the mounted split. Never pick a destination through a projection.
    if(!onScene&&!(commands.split&&(e.target===root||e.target.closest?.('#map-dock,#map-look'))))return;
    if(gesture){gesture.pick=false;return;}
    if(e.isPrimary===false)return;
    const pick=onScene&&canPointAtWorld(node,e);
    e.preventDefault();e.stopImmediatePropagation();
    const {left,top,width,height}=node.getBoundingClientRect();
    gesture={id:e.pointerId,pick,startX:e.clientX,startY:e.clientY,x:e.clientX,y:e.clientY,
      basis:renderer.opticalBasis(),u:(e.clientX-left)/width,v:(e.clientY-top)/height};
    try{node.setPointerCapture(e.pointerId);}catch{}
  }
  function move(e){
    const g=gesture;
    if(!g||g.id!==e.pointerId)return;
    e.preventDefault();e.stopImmediatePropagation();
    if(!g.drag&&Math.hypot(e.clientX-g.startX,e.clientY-g.startY)<6)return;
    g.drag=true;
    rotate(e.clientX-g.x,e.clientY-g.y);
    g.x=e.clientX;g.y=e.clientY;
  }
  function rotate(dx,dy){
    if(!orbitCar?.(dx,dy))camera?.rotate(dx,dy);
    wake=true;
  }
  function lift(e){
    const g=gesture;
    if(!g||g.id!==e.pointerId)return;
    gesture=null;
    if(e.type!=='pointerup'||!ready())return;
    e.preventDefault();e.stopImmediatePropagation();
    if(g.pick&&!g.drag&&Math.hypot(e.clientX-g.startX,e.clientY-g.startY)<6){
      const point=pickWalk(traffic.graph,g.basis,g.u,g.v);
      if(heat&&!point)return;
      releaseHeat();commands.tap(point);
    }
  }
  root.addEventListener('pointerdown',press,true);
  root.addEventListener('pointermove',move,true);
  for(const event of ['pointerup','pointercancel','lostpointercapture'])root.addEventListener(event,lift,true);
  function mapFrame(state,time,inset,inWorld){
    const snapshot=renderer.fields.mapFrame();
    const stand=Boolean(state.demoCamera?.shot?.stand);
    if(inWorld || !(inset && snapshot?.primary && snapshot.cameraBasis))ObservationMap.clearBackdrop(canvas);
    if(!snapshot?.primary||!snapshot.cameraBasis || inWorld && !commands.split){
      ObservationMap.hide(observationMap);
      return {visionOpacity:1};
    }
    const {normal,hologram}=ObservationMap.layers[0];
    const solids=(bounds,filter,metrics)=>renderer.fields.mapSolids(state.selectedDeviceId,bounds,filter,metrics);
    const projection=ObservationMap.blindSpots(state.map,solids,time,{stand,normal});
    if(!commands.split)return paintObservationPanes(snapshot,projection,false,hologram);
    if(inset && !inWorld)ObservationMap.drawBackdrop(canvas,surface(),snapshot,projection,hologram,palette);
    prepare??=createPinMapFrame(globalThis.THREE);
    const angle=minimapPins.angle(state.mapId),basis=ObservationMap.cameraFor(snapshot,false,angle);
    const actorColor=state.actor.color,pins=minimapPins.forMap(state.mapId);
    const selection=prepare(state.map,snapshot.primary,pins,(bounds,metrics)=>solids(bounds,undefined,metrics),
      {basis,actorColor,compact:true,pointScale:commands.reach});
    const pane=observationMap,dock=pane.parentElement;
    while(dock.children.length>1)dock.lastElementChild.remove();
    if(pane.hidden)pane.hidden=false;
    pane.style.opacity=String(hologram);
    const viewport={width:pane.clientWidth,height:pane.clientHeight};
    const result=ObservationMap.draw(pane,snapshot,{normal,time,compact:true,scale:1,selection,
      angle,palette,viewport,plainTint:true,actorColor,projection:false});
    return {visionOpacity:normal,drawn:result?.drawn,selected:selection.selected,reach:selection.localReach};
  }
  function marker(){
    const p=commands.pick??traffic.pin();
    const pos=locateTarget(renderer.opticalBasis(),p);
    mark.hidden=!pos;
    if(!pos)return;
    const box=surface().getBoundingClientRect(),space=root.getBoundingClientRect();
    mark.style.left=(box.left-space.left+pos.x*box.width)+'px';
    mark.style.top=(box.top-space.top+pos.y*box.height)+'px';
  }
  function draw(time){
    if(!traffic)return;
    const dt=previous==null?0:time-previous;
    previous=time;
    const size=root.clientWidth+'/'+root.clientHeight+'/'+devicePixelRatio;
    if(traffic.paused&&!wake&&size===viewport)return;
    viewport=size;
    if(!traffic.paused){
      carry+=Math.max(0,Math.min(dt,100))*PLATE_HZ/1000;
      const n=Math.floor(carry);carry-=n;
      if(heat){
        heat.tick(n);
        if(heat.complete){
          heat=createRace(local().map);savedTick=-1;signature=null;
          if(!heat)opening.hide();
        }
      }else traffic.tick(n);
    }
    const resident=local(),demo=(heat??traffic).frame(resident),tick=(heat??traffic).clock;
    if(heat && demo.raceDisplay&&!demo.demoCamera){
      Object.assign(demo,raceView(demo.actor,demo.raceDisplay,demo.raceDisplay.heading,reducedMotion.matches,
        (commands.split?canvas:root).clientWidth/Math.max(1,root.clientHeight),root.clientHeight));
    }
    const pick=camera.selection();
    const cam=demo.demoCamera=camera.frame(demo.actor,tick,heat?demo.demoCamera:null);
    // A local observation can temporarily borrow the viewport. Traffic,
    // camera selection, paused clock and pending orders stay on the Demo.
    const state=present?.(demo,resident)??demo,borrowed=state!==demo;
    write(lens,borrowed?(state.drivingBodies.camera==='director'?'Cinematic car':'Follow car'):
      pick==='auto'?'':cam.name);
    let mapWork;
    const paintStart=performance.now();
    const inset=commands.split&&(!borrowed||!!state.demoCamera?.shot?.stand);
    renderer.draw(state,{openingCamera:cam.view==='director',projection:!commands.split||inset,avatarHud:false,
      blindOpacity:ObservationMap.layers[0].hologram,reducedMotion:reducedMotion.matches,wakeMap:panesChanged,
      drawMap:inWorld=>mapWork=mapFrame(state,time,inset,inWorld)});
    wake=panesChanged=false;
    if(heat&&!borrowed){
      opening.draw(demo.raceDisplay,renderer.opticalBasis(),reducedMotion.matches);
      mark.hidden=true;
    }else{
      if(heat)opening.hide();
      caption();marker();
    }
    if(!traffic.paused&&(tick-savedTick>=(heat?10:2)*PLATE_HZ||traffic.status().checkpoint.tick!==savedPoint))save();
    globalThis.maxDesktopBenchmarkFrame?.({time,cost:performance.now()-paintStart,mode:'demo',mapId:state.mapId,
      adapter:renderer.graphicsDevice?.()??'Canvas 2D',x:state.actor.x,y:state.actor.y,z:state.actor.z,
      mapWork,activity:demo.raceDisplay??traffic.status(),camera:cam,projection:renderer.opticalBasis()});
  }
  return {start,exit,draw,context,get active(){return !!traffic;},
    repaint(){wake=panesChanged=true;},
    resumeClock(){gesture=null;previous=null;wake=true;},
    nextLens(){commands?.nextLens();},rotate};
}
