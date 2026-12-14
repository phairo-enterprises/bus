import {PLATE_HZ} from './plate-movement.js';
import {createDemoCamera} from './demo-camera.js';
import {createDemoTraffic} from './demo-traffic.js';
import {createDemoCommands} from './demo-commands.js';
import {pickWalk} from './demo-target.js';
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
export function createTouchDemo({root,canvas,renderer,local,deck,leave,canPlay,present,
  observationMap,paintObservationPanes,palette,reducedMotion}){
  const hud=make('div','demo-caption'),name=make('strong','demo-name'),role=make('span','demo-role');
  const task=make('div','demo-task'),route=make('div','demo-route'),lens=make('div','demo-lens');
  const mark=make('div','demo-spot'),reward=make('div','demo-proof');
  const heading=make('div','demo-heading');
  heading.append(name,role);hud.append(heading,task,route);
  mark.setAttribute('aria-hidden','true');
  reward.setAttribute('role','status');
  let traffic,camera,commands,previous,carry=0,gesture,prepare,signature,viewport;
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
    write(label,proof.name+' · circuit proved');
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
    const a=traffic.status(),paused=traffic.paused;
    const place=a.goal,travel=a.activity==='Ready'||a.blocked?'':' → '+place;
    write(name,a.name);
    write(role,'Demo bot · '+(a.mode==='exact'?'Exact':'Strawman')+(a.control?' · Directing':''));
    write(task,(paused?'Paused · ':'')+(direction[a.key]?direction[a.key]+' ':'')+a.activity+travel);
    write(route,a.blocked??commands.caption(a));
    const key=[a.id,a.activity,a.taskName,!!a.key,a.mark?.witness,a.mark?.proved,a.control,paused].join('/');
    if(key!==signature){signature=key;deck.refresh();}
  }
  function change(){
    if(!traffic)return;
    if(held!==traffic.paused){held=traffic.paused;previous=null;}
    signature=null;wake=true;panesChanged=true;
    layout();caption();
  }
  function context(){
    return {id:'arcade',inputContext:'touch-demo',keys:[],demo:commands.face(),blocked:!canPlay()};
  }
  function start(){
    if(traffic)return true;
    const state=local();
    const entropy=crypto.getRandomValues(new Uint32Array(1))[0];
    traffic=createDemoTraffic(state.map,entropy);
    camera=createDemoCamera();
    commands=createDemoCommands(traffic,camera,{change,exit,celebrate,
      hasActivePins:()=>minimapPins.forMap(state.mapId).some(pin=>pin.enabled!==false)});
    previous=null;carry=0;gesture=null;held=false;wake=true;signature=null;panesChanged=true;
    attr(root,'demo','true');
    root.append(hud,lens,mark,reward);
    mark.hidden=true;
    renderer.clearAvatarHud?.();
    layout();
    return true;
  }
  function exit(){
    if(!traffic)return;
    clearTimeout(timeout);
    traffic=camera=commands=gesture=previous=prepare=null;
    hud.remove();lens.remove();mark.remove();reward.replaceChildren();reward.remove();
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
    if(!ready()||gesture||e.button!==0||e.isPrimary===false)return;
    const node=surface();
    if(e.target!==node&&e.target!==canvas)return;
    e.preventDefault();e.stopImmediatePropagation();
    const {left,top,width,height}=node.getBoundingClientRect();
    gesture={id:e.pointerId,startX:e.clientX,startY:e.clientY,x:e.clientX,y:e.clientY,
      basis:renderer.opticalBasis(),u:(e.clientX-left)/width,v:(e.clientY-top)/height};
    try{node.setPointerCapture(e.pointerId);}catch{}
  }
  function move(e){
    const g=gesture;
    if(!g||g.id!==e.pointerId)return;
    e.preventDefault();e.stopImmediatePropagation();
    if(!g.drag&&Math.hypot(e.clientX-g.startX,e.clientY-g.startY)<6)return;
    g.drag=true;
    camera.rotate(e.clientX-g.x,e.clientY-g.y);wake=true;
    g.x=e.clientX;g.y=e.clientY;
  }
  function lift(e){
    const g=gesture;
    if(!g||g.id!==e.pointerId)return;
    gesture=null;
    if(e.type!=='pointerup'||!ready())return;
    e.preventDefault();e.stopImmediatePropagation();
    if(!g.drag&&Math.hypot(e.clientX-g.startX,e.clientY-g.startY)<6)
      commands.tap(pickWalk(traffic.graph,g.basis,g.u,g.v));
  }
  root.addEventListener('pointerdown',press,true);
  root.addEventListener('pointermove',move,true);
  for(const event of ['pointerup','pointercancel','lostpointercapture'])root.addEventListener(event,lift,true);
  function mapFrame(state,time){
    const snapshot=renderer.fields.mapFrame();
    if(!snapshot?.primary||!snapshot.cameraBasis){
      ObservationMap.hide(observationMap);
      return {visionOpacity:1};
    }
    const {normal,hologram}=ObservationMap.layers[0];
    const solids=(bounds,filter,metrics)=>renderer.fields.mapSolids(state.selectedDeviceId,bounds,filter,metrics);
    if(!commands.split){
      const space=state.map.space;
      return paintObservationPanes(snapshot,{feeds:[],normal,time,projection:true,cinematic:true,
        scene:state.map,hidePortrait:true,terrain:space?.plates,terrainPreview:space?.terrainPreview,
        readSolids:solids},false,hologram);
    }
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
      const n=Math.floor(carry);carry-=n;traffic.tick(n);
    }
    const resident=local(),demo=traffic.frame(resident),tick=traffic.clock;
    const pick=camera.selection(),cam=demo.demoCamera=camera.frame(demo.actor,tick);
    // A local observation can temporarily borrow the viewport. Traffic,
    // camera selection, paused clock and pending orders stay on the Demo.
    const state=present?.(demo,resident)??demo,borrowed=state!==demo;
    write(lens,borrowed?(state.drivingBodies.camera==='director'?'Cinematic car':'Follow car'):
      (pick==='auto'?'Auto · ':'')+cam.name);
    let mapWork;
    const paintStart=performance.now();
    renderer.draw(state,{openingCamera:cam.view==='director',projection:!commands.split,avatarHud:false,
      reducedMotion:reducedMotion.matches,wakeMap:panesChanged,drawMap:()=>mapWork=mapFrame(state,time)});
    wake=panesChanged=false;
    caption();marker();
    globalThis.maxDesktopBenchmarkFrame?.({time,cost:performance.now()-paintStart,mode:'demo',mapId:state.mapId,
      adapter:renderer.graphicsDevice?.()??'Canvas 2D',x:state.actor.x,y:state.actor.y,z:state.actor.z,
      mapWork,activity:traffic.status(),camera:cam,projection:renderer.opticalBasis()});
  }
  return {start,exit,draw,context,get active(){return !!traffic;},
    repaint(){wake=panesChanged=true;},
    resumeClock(){gesture=null;previous=null;wake=true;},
    nextLens(){commands?.nextLens();},rotate(dx,dy){camera?.rotate(dx,dy);wake=true;}};
}
