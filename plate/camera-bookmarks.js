import {cameraModes,hasFollowHeight,followHeightOptions} from './plate-camera.js';
import {eyeHeading} from './avatar-eye.js';
import {validObservationPose as validPose} from './observation-camera.js';
import {sceneEnvironment} from './scene-environment.js';
import {pairedEnvironment} from './world-drive-history.js';
import {replayDigest} from './replay-digest.js';

const prefix='max.plate.camera-bookmark.v1/';
const key=(id,label,run)=>({id,label,run});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const modeName=id=>cameraModes.find(([mode])=>mode===id)?.[1];
const validAngle=value=>Number.isFinite(value)&&Math.abs(value)<=2*Math.PI;
const validName=name=>typeof name==='string'&&name.trim().length&&name.length<=64;
const finiteVector=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(Number.isFinite);

function validate(data){
  const lens=data?.lens,mode=lens?.view;
  if(!modeName(mode)||!validName(data.name)||!Number.isSafeInteger(data.time)||
    !Number.isFinite(new Date(data.time).getTime())||typeof data.mapId!=='string'||typeof data.scene!=='string'||
    typeof lens.slot!=='string'||!Number.isFinite(lens.zoom)||lens.zoom>5||
    lens.zoom<(mode==='first'?5:mode==='free'?1:mode==='director'?2**-20:Number.EPSILON)||
    !['level','elevated','shoulder'].includes(lens.sightline)||
    !['head','barrel'].includes(lens.nearEndpoint)||!Number.isFinite(lens.height)||lens.height< -100||lens.height>25||
    (data.secondary!==null&&!finiteVector(data.secondary,6))||
    !finiteVector(data.look,3)||!data.look.every(validAngle)||
    !['eye','orbit','free'].includes(data.basis)||
    (mode==='free')!==(data.basis==='free')||(mode==='free'&&!validPose(data.pose)))
    throw Error('Invalid camera bookmark.');
  return data;
}

// A scene comprises the installed map and authored layout, independently
// of the current simulation tick, viewport size or resident terrain tiles.
function cameraContext({game,world},{renderer,blocked}){
  const local=game.getState(),status=world.status();
  if(blocked?.()||game.driving?.manual===false||local.mode!=='play'||local.terrainLoading||local.courseLoading||
    local.actor.eyeManeuver||world.watching||status.holdScene||['interrupted','joining'].includes(status.mode))
    throw Error('Resume the main scene and finish camera transitions first.');
  const {map,mapId,actor,castMember}=world.view(local);
  if(!mapId||mapId!==local.mapId||mapId!==renderer.bookmarkMapId||map.cabinetExhibit||actor.eyeManeuver)
    throw Error('Return to the active scene camera first.');
  const live=world.live(),place=live?world.waitRooms?.place():null;
  if(live&&!place)throw Error('Shared place identity unavailable.');
  const environment=sceneEnvironment(mapId),paired=pairedEnvironment(environment);
  const stamp=source=>replayDigest(JSON.stringify([source,map.revision,map.room?.signature,
    map.worldLayout?.signature,map.waitRoom?.id,world.activePlateId,world.sharedPlateId,
    world.waitRooms?.state()?.currentId,world.portalState?.realm,live,place,castMember]));
  const view=renderer.viewState(),angles=renderer.viewAngles();
  // The raw attached observer in viewAngles also covers the interval
  // between a toggle and the next painted fields.
  const observer=angles[6],secondary=observer?
    [observer.x,observer.y,observer.z??0,observer.lookX,observer.lookZ,observer.facing]:null;
  return {scene:stamp(environment),priorScene:paired&&stamp(paired),mapId,view,secondary,actor,angles,spatial:renderer.usesBodyLook(map)};
}
function basisFor(view,spatial){
  return view==='free'?'free':view==='director'||!spatial?'orbit':'eye';
}
const eye=actor=>[eyeHeading(actor),actor.lookPitch??0,actor.lookRoll??0];
function capture(context,renderer){
  const {scene,mapId,view,secondary,actor,angles,spatial}=context;
  const basis=basisFor(view.view,spatial);
  const pose=basis==='free'?renderer.observerPose?.():undefined;
  if(basis==='free'&&!validPose(pose))throw Error('Free camera offsets unavailable. Select a follow or cinematic view.');
  const look=basis==='free'?[pose.yaw,pose.pitch,0]:basis==='orbit'?[angles[1],angles[2],0]:eye(actor);
  return {scene,mapId,secondary,basis,pose,look,
    lens:{view:view.view,slot:view.slot,zoom:view.zoom,height:view.cameraHeight,
      sightline:view.sightline,nearEndpoint:view.nearEndpoint}};
}

function apply(mark,context,{renderer,switchView}){
  const {scene,view,actor,angles,secondary,spatial}=context;
  const {basis,lens,look}=mark;
  if((mark.scene!==scene&&mark.scene!==context.priorScene)||mark.mapId!==context.mapId)throw Error('Scene or layout revision differs. Open the matching scene first.');
  if(!same(mark.secondary,secondary))throw Error('Secondary observer differs. Restore the original observer relationship first.');
  if(!view.modes.some(([mode])=>mode===lens.view)||basis!==basisFor(lens.view,spatial))
    throw Error('Camera basis unavailable in the current view.');
  if(lens.view==='director'&&lens.slot!=='auto'&&!(renderer.hasCameraStation?.(lens.slot)??view.slots.some(slot=>slot.id===lens.slot)))
    throw Error('Cinematic station unavailable.');
  if(basis==='free'&&(!renderer.restoreObserverPose||!renderer.observerPose))
    throw Error('Free camera offsets unavailable.');
  // The live eye sets both the follow orientation and the movement basis.
  // Restoring incompatible look angles would turn the physical avatar.
  if(basis==='eye'&&!same(eye(actor),look))
    throw Error('Avatar look differs. Match the saved heading, pitch and roll first.');
  if(basis==='orbit'&&(!Number.isFinite(angles[1])||!Number.isFinite(angles[2])||!renderer.restoreOrbitAngles))
    throw Error('Camera orbit unavailable.');
  // Intermediate heights come from the current rail. Changing adjacent
  // saved stops to reproduce a different curve would alter other views.
  const follow=hasFollowHeight(lens.view);
  const setHeight=follow && lens.zoom<5 && renderer.cameraHeightAt(lens.zoom)!==lens.height;
  if(setHeight&&!followHeightOptions.some(([height])=>height===lens.height))
    throw Error('Saved camera height no longer matches the current zoom curve.');
  switchView(lens.view,lens.view==='director'?lens.slot:undefined);
  renderer.setZoom(lens.zoom);
  // A pointer orbit can be routed into the body or a hologram. Only restore
  // the camera-local angles after validating the observer and the rail.
  if(basis==='orbit')renderer.restoreOrbitAngles(look[0],look[1]);
  if(basis==='free'&&!renderer.restoreObserverPose(mark.pose))throw Error('Free camera offsets rejected.');
  if(follow){
    if(view.sightline!==lens.sightline)renderer.setSightline(lens.sightline);
    if(setHeight)renderer.setCameraHeight(lens.height);
  }
  if((follow||lens.view==='first')&&view.nearEndpoint!==lens.nearEndpoint)renderer.setNearEndpoint(lens.nearEndpoint);
  return 'Restored '+mark.name;
}

// One immutable record per key avoids stale directory rewrites across tabs.
function list(storage){
  const rows=[];
  let damaged=0;
  for(let i=0;i<storage.length;i++){
    const id=storage.key(i);
    if(!id?.startsWith(prefix))continue;
    const raw=storage.getItem(id);
    try{
      if(prefix+replayDigest(raw)!==id)throw Error('Changed bookmark.');
      rows.push({id,raw,mark:validate(JSON.parse(raw))});
    }catch{damaged++;}
  }
  return {rows:rows.sort((a,b)=>b.mark.time-a.mark.time),damaged};
}

export function openCameraBookmarks(ctx,options){
  const {renderer,back,browser=globalThis}=options;
  const context=()=>cameraContext(ctx,options);
  ctx.releaseInputs?.();
  // Details and Remove each own a visit, even when they refer to the same bookmark.
  function page(spec){
    let current;
    const guard=run=>run&&(()=>{if(current?.())return run();});
    ctx.show({...spec,back:guard(spec.back),
      items:spec.items.map(item=>({...item,run:guard(item.run)}))});
    current=ctx.currentVisit();
  }
  function home(start=0,message=''){
    let rows,damaged;
    try{({rows,damaged}=list(browser.localStorage));}
    catch{return page({id:'camera-bookmark-error',title:'Camera bookmarks',back,
      description:'Device storage unavailable.',items:[key('retry','Retry',()=>home())]});}
    const items=[key('save','Save current view',()=>{
      const snapshot=capture(context(),renderer);
      let current;
      ctx.edit('Camera bookmark name',modeName(snapshot.lens.view),value=>{
        if(!current())return;
        const mark=validate({...snapshot,name:value.trim(),time:Date.now()});
        const now=context();
        if(mark.scene!==now.scene||!same(mark.secondary,now.secondary))
          throw Error('Scene or observer changed. Capture a fresh view.');
        const storage=browser.localStorage,raw=JSON.stringify(mark),id=prefix+replayDigest(raw);
        storage.setItem(id,raw);
        if(storage.getItem(id)!==raw)throw Error('Camera bookmark save unconfirmed.');
        home(0,'Saved '+mark.name);
      },()=>{if(current())home(start);});
      current=ctx.currentVisit();
    })];
    for(const row of rows.slice(start,start+8)){
      const {mark,id,raw}=row;
      const again=()=>home(start);
      function check(){
        if(browser.localStorage.getItem(id)!==raw)throw Error('Bookmark changed. Refresh the directory.');
      }
      items.push(key('view-'+id.slice(prefix.length),mark.name+' · '+mark.mapId,()=>{
        const angles=mark.look.map(n=>(n*180/Math.PI).toFixed(2)+'°').join(', ');
        const lens=mark.lens;
        page({id:'camera-bookmark',title:mark.name,back:again,
          description:[mark.mapId+' · '+mark.scene.slice(0,12)+' · '+new Date(mark.time).toLocaleString(),
            modeName(lens.view)+' · '+(lens.zoom*100).toPrecision(5)+'% · '+(lens.view==='director'?lens.slot:lens.sightline),
            (mark.basis==='orbit'?'Camera orbit':mark.basis==='free'?'Avatar-relative camera':'Avatar eye')+
              ' · heading, pitch, roll '+angles+(mark.secondary?' · secondary observer':' · main observer only')].join('\n'),
          items:[key('restore','Restore camera',()=>{
            check();
            const note=apply(mark,context(),options);
            ctx.returnTo3D();
            ctx.toast(note);
          }),key('remove','Remove bookmark',()=>{
            page({id:'camera-bookmark-remove',title:'Remove '+mark.name+'?',back:again,
              items:[key('keep','Keep bookmark',again),key('confirm','Remove',()=>{
                check();
                browser.localStorage.removeItem(id);
                if(browser.localStorage.getItem(id)!==null)throw Error('Bookmark removal unconfirmed.');
                home(0,'Removed '+mark.name);
              })]});
          })]});
      }));
    }
    if(start>0)items.push(key('previous','Previous bookmarks',()=>home(start-8)));
    if(start+8<rows.length)items.push(key('next','More bookmarks',()=>home(start+8)));
    page({id:'camera-bookmarks',title:'Camera bookmarks',items,back,
      description:[message,rows.length+' saved on device · camera only, no teleport.',
        damaged?damaged+' damaged entries retained outside the directory.':''].filter(Boolean).join('\n')});
  }
  home();
}
