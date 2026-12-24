// Authenticated MAX website room. All movement,
// camera input, mesh compilation and contacts remain in the MAX engine.
import {levelClear,levelGround,mountLevel,measuredSupport,stageId} from './live-level-stage.js';
import {openLevelLayout} from './live-level-commands.js';
import {cityReceiptId} from './city-attention.js';
import {sessionActorViews} from './session-badges.js';
import {programFrameMs} from './program-feed.js';
import {parts,safeTransition,seatLeaseMs} from './live-level-contact.js';
import {workshopPackage} from './workshop-package.js';
import {composeWorkshop,createWorkshop,shapeDefaults,workshopKey} from './plate-workshop.js';
import {physicalWorkshopPart} from './community-workshop-geometry.js';
import {arcadeColors} from './arcade-palette.js';
import {arrivalBank} from './arrival-cabinets.js';
import {court} from './arcade-court.js';
import {standingOn} from './survey-support.js';
import {supportBelow} from './tectonic-plates.js';

const id=file=>file.source.revision;
const captions={box:'Box',ramp:'Ramp',move:'Move',remove:'Erase',prior:'Preview',stage:'Stage',cycle:'Cycle',
  discard:'Drop',refresh:'Info',return:'Back',next:'Next',compare:'View'};
const key=(id,label,run)=>({id,label,short:captions[id]??label.split(' ')[0],run});
const poseKeys=['x','y','z','vx','vy','vz','lookX','lookZ','lookPitch','lookRoll','facing','spinAngle','color','grounded'];
const sample=state=>Object.fromEntries([['tick',state.tick],...poseKeys.map(k=>[k,state.actor[k]])]);
const eligible=state=>state.mapId==='backup-strats' && state.map.worldFoundation &&
  !state.ratRaceActive && !state.map.waitRoom && !state.arcadeRide && state.mode==='play';
function scratch(file,library){
  // Never let the private plate touch the creator's stored Workshop.
  let data=JSON.stringify({version:1,active:file.document.id,documents:[
    {document:file.document,authoredTurns:true,revision:id(file)}]});
  return createWorkshop({storage:{getItem:()=>data,setItem:(_,value)=>{data=value;}},library});
}
function initialPosition(actor,{size:[w,h]}){
  // A short native tread leaves the four original arrival displays clear.
  const d=2*court.radius;
  const length=Math.hypot(actor.lookX,actor.lookZ)||1;
  const forwardX=actor.lookX/length,forwardZ=actor.lookZ/length;
  const lead=(w*Math.abs(forwardX)+d*Math.abs(forwardZ))/2+3*court.radius;
  return {pose:{x:Math.round(actor.x+lead*forwardX-w/2),y:Math.round(court.floor-actor.y+h),
    z:Math.round(actor.z+lead*forwardZ-d/2),turn:0},size:[w,h,d]};
}

// Read-only room inspection uses the same contact query as the surveyed stage.
// No actor, controller, server credential or writable map reference is exposed.
let inspect=()=>null;
export function readLevelOne(){return inspect();}

export function joinLevelOne({role,game,root,library,devices,toast,park,release,open,close,active}){
  const editor=role==='editor',seat=cityReceiptId();
  let refresh,installedAt;
  let name,room,epoch,peer,received=-Infinity,watching=false,following=editor;
  let seq=0,timer,sending=false,pending,warning='',generation=0,selected=null,latest;
  let layer=[],activeLevel=null,preview=[],projection,priorMap,previewTag,compare=false;
  const terrain=game.getState().map.space.terrainRevision;
  const fresh=()=>peer && performance.now()-received<2200;
  function register(resident){
    return mountLevel(levelGround(resident),activeLevel);
  }
  function install(next){
    if(next.terrain!==terrain)throw Error('This plate belongs to another Level One map.');
    const committed=parts(next.active);
    const visual=parts(next.draft).map(p=>({...p,color:arcadeColors.cyan}));
    const before=room;
    if(!before || id(next.active)!==id(before.active) ||
      JSON.stringify(before.active)!==JSON.stringify(next.active) || JSON.stringify(before.activeLevel)!==JSON.stringify(next.activeLevel)){
      // A disconnected player could have moved since the last host sample.
      // Keep the old geometry until the local body can adopt the committed layer.
      const state=game.getState();
      if(before && eligible(state) && (!safeTransition(before.active,next.active,[state.actor]) ||
          !levelClear(before.activeLevel,next.activeLevel,[state.actor])))
        throw Error('Step clear of the changed surface to receive the committed map.');
      const previous=layer,oldLevel=activeLevel;
      layer=committed;activeLevel=next.activeLevel;
      try{game.refreshWorldLayout();}
      catch(error){layer=previous;activeLevel=oldLevel;game.refreshWorldLayout();throw error;}
    }
    if(!before || id(before.draft)!==id(next.draft) || id(before.active)!==id(next.active))priorMap=null;
    room=next;installedAt=Date.now();preview=visual;
    if(!before||id(before.draft)!==id(next.draft)||applied())compare=false;
    if(!room.draft.document.placements.some(p=>p.id===selected))selected=room.draft.document.placements.at(-1)?.id;
    if(!before)toast(editor?'Level One editor · Open Tectonic plate editor to follow or edit.':'Level One · Player');
    else if(id(before.active)!==id(room.active))toast('Level One · Collision revision '+id(room.active)+' active');
    else if(room.stage)toast('Level One · Draft '+id(room.draft)+' staged. Collision unchanged.');
    else toast(id(room.active)===id(room.draft)?'Level One · Preview closed':'Level One · Visual draft '+id(room.draft)+' only');
  }
  const applied=()=>room && id(room.draft)===id(room.active);
  function compose(base){
    return composeWorkshop(base,layer,library,devices,'level-'+workshopKey(JSON.stringify(layer)));
  }
  function view(state){
    if(!name || !eligible(state))return state;
    const other=fresh()?peer:null;
    let frame=state;
    if(other && !following){
      const seats=sessionActorViews({app:{room:'world'},tick:state.tick,peerView:{version:2}},
        [other],(_,p)=>p);
      frame={...state,peers:[...(state.peers??[]),...seats]};
    }
    // Replace only the draw layout. The solver always sees game.getState().map.
    if(room && !applied() && !compare){
      if(priorMap!==state.map){
        priorMap=state.map;
        const layout=state.map.worldLayout;
        previewTag=layout.signature+';visual:'+id(room.draft);
        const model=JSON.stringify(room.draftLevel)===JSON.stringify(room.activeLevel)?state.map:
          mountLevel(state.map,room.draftLevel,true);
        projection={...model,worldLayout:{...layout,signature:previewTag,workshopParts:preview}};
      }
      frame={...frame,map:projection};
    }
    return frame;
  }
  function monitor(state){
    // On a slow rendered frame the program timeout can elapse before the next
    // pose arrives. Hold the last observed eye, without extrapolating or using
    // it as an editing target. A departure clears peer on the next response.
    if(!name || !following || !eligible(state) || !peer || performance.now()-received>=seatLeaseMs)return null;
    return {...state,tick:peer.tick,actor:{...state.actor,...peer},actorName:peer.name};
  }
  function request(action){
    const state=game.getState();
    return {role,seat,name,seq:++seq,epoch,terrain,known:room?.serial,following,
      pose:active() && eligible(state)?sample(state):null,action};
  }
  async function sync(){
    clearTimeout(timer);
    if(!name || sending)return;
    const current=generation,edit=pending;
    pending=null;sending=true;
    try{
      const response=await fetch('/api/world/level-one/sync',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(request(edit?.action)),cache:'no-store',signal:AbortSignal.timeout?.(6000)});
      const result=await response.json();
      if(current!==generation)return;
      if(!response.ok)throw Error(result.error||'Room unavailable.');
      if(result.map)install(result.map);
      epoch=result.epoch;room.blocked=result.blocked;
      const wasHere=!!peer,wasWatching=watching;
      peer=result.peer;watching=result.watching;received=performance.now();
      if(!edit && (result.map || wasHere!==!!peer || wasWatching!==watching))refresh?.();
      if(warning)toast('Level One reconnected.');
      warning='';edit?.resolve();
    }catch(error){
      if(edit)edit.reject(error);
      else if(warning!==error.message){toast(error.message);warning=error.message;}
    }finally{
      sending=false;
      if(name)timer=setTimeout(sync,pending?0:warning?1000:programFrameMs);
    }
  }
  function send(action,expected){
    if(!editor||pending||!room||expected!==room.serial)throw Error('Reopen the current Level One revision.');
    return new Promise((resolve,reject)=>{pending={action:{...action,expected},resolve,reject};void sync();});
  }
  function leave(){
    if(!name)return;
    const body=JSON.stringify({...request(),leave:true});
    ++generation;clearTimeout(timer);name=null;peer=null;refresh=null;
    pending?.reject(Error('Visit ended.'));pending=null;
    void fetch('/api/world/level-one/sync',{method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:true}).catch(()=>{});
  }
  addEventListener('pagehide',leave);
  function connect(value){name=value;park();void sync();}
  function commands(){
    release();
    const ctx=open('Level One · Shared plate');
    function home(note=''){
      const expected=room?.serial,actions=[],current=room?.draft.document.placements.find(p=>p.id===selected);
      const target=following?(fresh()?peer:null):game.getState().actor;
      const describe=room?'Collision r'+id(room.active)+' · '+(applied()?'current map':
        (room.stage?'sealed r':'visual r')+id(room.draft))+' · '+(room.cycleMs?room.cycleMs+' ms cycle':'manual cycle'):'Waiting for the host';
      const status=fresh()?(following?'Watching ':'Nearby ')+peer.name:watching?'Editor watching':editor?'Waiting for player':'Waiting for editor';
      function act(action){
        const still=ctx.currentVisit();
        if(!still())return;
        if(warning)return home(warning);
        try{
          void send(action,expected).then(()=>{if(still())home();},e=>{if(still())home(e.message);});
        }catch(error){home(error.message);}
      }
      function edit(mutator){
        try{
          if(room.serial!==expected)return home('Review the updated revision.');
          const copy=scratch(room.draft,library);
          mutator(copy);
          act({op:'draft',file:workshopPackage(copy.document,id(room.draft))});
        }catch(error){home(error.message);}
      }
      if(editor){
        actions.push(key('mode',following?'Pilot editor body':'Watch player',()=>{
          following=!following;release();park();close();void sync();
        }));
        if(room && !room.stage){
          actions.push(key('layout','Level One layout',()=>openLevelLayout(ctx,{scene:room.draftLevel,active:room.activeLevel,back:home,
            actor:()=>following?(fresh()?peer:null):game.getState().actor,
            adjust:(target,fields)=>act({op:'adjust',target,fields}),
            commit:level=>act({op:'draft',file:room.draft,level})})));
          if(target)for(const type of ['box','ramp']){
            const at=initialPosition(target,shapeDefaults[type]);
            actions.push(key(type,captions[type]+' · Preview '+type+' ahead',()=>edit(copy=>{
              selected=copy.place(library.entries.find(p=>p.id==='shape/'+type),at.pose);
              copy.resize([selected],at.size);
            })));
          }
          if(current){
            const all=room.draft.document.placements;
            if(all.length>1)actions.push(key('next','Select next piece',()=>{
              selected=all[(all.indexOf(current)+1)%all.length].id;home();
            }));
            actions.push(key('move','Move selected piece',()=>{
              const label='X, height, Z, quarter turns';
              ctx.edit(label,[current.x,current.y,current.z,current.turn].join(' '),raw=>{
                const words=raw.trim().split(/[\s,]+/);
                if(words.length!==4 || !words.every(v=>/^-?\d+$/.test(v)))return home('Enter four whole numbers.');
                const [x,y,z,turn]=words.map(Number);
                edit(copy=>copy.move([current.id],{x,y,z,turn}));
              },()=>home());
            }),key('remove','Remove selected piece',()=>edit(copy=>copy.remove([current.id]))));
          }
          if(!applied())actions.push(key('stage','Stage r'+id(room.draft),()=>act({op:'stage'})));
          else if(room.previous!==null)actions.push(
            key('undo','Undo · Stage r'+room.previous,()=>act({op:'undo'})),
            key('prior','Preview rollback r'+room.previous,()=>act({op:'restore',revision:room.previous})));
        }
        if(room?.stage && !room.cycleMs)actions.push(key('cycle','Advance one cycle',()=>act({op:'advance'})));
        if(room && !applied())actions.push(key('discard','Discard draft',()=>act({op:'discard'})));
      }
      if(room&&!applied())actions.push(key('compare',compare?'Show visual draft':'Show current map',()=>{
        compare=!compare;close();
      }));
      actions.push(key('refresh','Refresh status',()=>home()),key('return','Return to world',close));
      const where=current?' · Piece '+(room.draft.document.placements.indexOf(current)+1)+' at '+[current.x,current.y,current.z].join(' '):'';
      ctx.show({id:'level-one-live',title:'MAX Studio · '+status,description:[note||warning,describe+where,
        room?.blocked?'Step away from changed pieces. Collision held.':''].filter(Boolean).join(' · '),
        items:actions,back:close});
      const here=ctx.currentVisit();
      refresh=()=>{if(here())home();};
    }
    home();
  }
  let drawnMap,sceneEvidence;
  const poses=state=>arrivalBank(state).map(d=>[d.id,d.x,d.y,d.z,d.yaw]);
  const corners=map=>map.ratWorld?.geometry.footprints.get(stageId)?.points;
  function needsPaint(s){
    if(!name || !room || !eligible(s))return false;
    if(latest?.serial!==room.serial || s.map!==drawnMap)return true;
    if(!following)return false;
    const a=s.actor,[x,y,z]=latest.point,[lx,lz,pitch,roll]=latest.look;
    return latest.subject!==a.name || x!==a.x || y!==a.y || z!==a.z || lx!==a.lookX ||
      lz!==a.lookZ || pitch!==(a.lookPitch??0) || roll!==(a.lookRoll??0);
  }
  function drawn(state){
    if(!name || !room || !eligible(state))return;
    if(drawnMap!==state.map){
      drawnMap=state.map;
      sceneEvidence={doors:poses(state),tip:corners(state.map),courses:state.map.ratWorld?.courses.length,
        marks:state.map.sharedJungle.lineup.seats.length};
    }
    latest={...sceneEvidence,serial:room.serial,installedAt,firstDraw:latest?.serial===room.serial?latest.firstDraw:Date.now(),tick:state.tick,subject:state.actor.name,point:[state.actor.x,state.actor.y,state.actor.z],
      look:[state.actor.lookX,state.actor.lookZ,state.actor.lookPitch??0,state.actor.lookRoll??0],
      parts:(state.map.worldLayout?.workshopParts??[]).length,preview:state.map.worldLayout?.signature===previewTag,displays:arrivalBank(state).length};
    root.dataset.liveRevision=String(id(room.active));
    root.dataset.livePreview=String(id(room.draft));
  }
  inspect=()=>{
    if(!room || !name)return null;
    const s=game.getState(),map=s.map;
    const contacts=preview.map(p=>{
      const slab=physicalWorkshopPart(p,court.floor).plates[0];
      const x=(slab.minX+slab.maxX)/2,z=(slab.minZ+slab.maxZ)/2;
      return {id:slab.id,x,z,standing:standingOn(map.space,x,z,slab.id)??null};
    });
    return structuredClone({role,following,watching,latest,serial:room.serial,active:id(room.active),draft:id(room.draft),
      staged:room.stage?.id??null,previous:room.previous,blocked:room.blocked,warning,peer:fresh()?peer:null,
      actor:sample(s),entry:map.entryPlate?.id,terrain,mounted:map.space.terrainRevision,movement:s.movement,
      liveDoors:poses(s),liveTip:corners(map),liveMark:map.sharedJungle.lineup.seats.at(-1),
      cabinets:map.space.solids.filter(d=>d.deviceId?.startsWith('arrival-')),
      support:measuredSupport(activeLevel,s.actor)??supportBelow(map,s.actor)?.id,contacts,solids:map.space.plates.filter(p=>p.workshop===room.active.document.id).map(p=>p.id)});
  };
  return {connect,commands,register,compose,view,monitor,needsPaint,drawn,leave,get following(){return !!name && following;},
    get joined(){return !!name;}};
}
