import {court} from './arcade-court.js';
import {unitsPerMetre} from './community-geometry.js';
import {PLATE_HZ} from './plate-movement.js';
import {sceneEnvironment} from './scene-environment.js';

export function sceneAnchor(value){
  const fields=value.trim().split(/[ ,]+/);
  if(fields.length!==4 || fields.some(n=>!/^-?\d+$/.test(n)||Math.abs(Number(n))>2**25))
    throw Error('Enter integer X, height above courtyard, Z and quarter-turns.');
  const [x,height,z,turn]=fields.map(Number);
  if(turn<0||turn>3)throw Error('Choose 0 to 3 clockwise quarter-turns.');
  return {x,height,z,turn};
}

function scope(state){
  if(state?.mode!=='play'||state.mapId!=='backup-strats'||state.map.waitRoom)return null;
  // Loading or evicting terrain changes the visible tiles within a scene.
  // Match the stream's authored layout and base revision across those updates.
  const resident=state.map.space?.courtyardResidency;
  const layout=resident?[resident.base,resident.layout]:state.map.worldLayout?.signature??null;
  return JSON.stringify([state.mapId,sceneEnvironment(state.mapId).revision,layout]);
}

// This record never enters the network peer collection or simulation state.
// Tick-based fit sampling preserves omitted vehicle legs and speed breaks.
export function createTraversalScene(readScene,driving){
  // The ordinary player owns manual movement. A vehicle view is a different
  // observer and cannot inherit an existing placement or its clock.
  const readLocal=state=>driving && !driving.manual?null:readScene(state);
  let replay=null;
  function begin(){
    const scene=readLocal(),revision=scope(scene);
    if(!revision)throw Error('Start local courtyard play before placing a replay.');
    const {x,y,z}=scene.actor;
    return {revision,arrival:scene.arrival,initial:[Math.round(x+64),Math.round(court.floor-y),Math.round(z),0].join(' ')};
  }
  function install(visit,row,segment,index,anchor){
    const scene=readLocal();
    if(!visit.revision || scope(scene)!==visit.revision || scene.arrival!==visit.arrival)
      throw Error('Scene changed. Choose an anchor in the current courtyard.');
    if(!segment.legs.some(leg=>!leg.skip))throw Error('No fitted walking interval in the selected segment.');
    replay={id:row.id,index,segment,anchor,revision:visit.revision,arrival:visit.arrival,
      tick:scene.tick,status:'Ready',time:segment.firstT};
  }
  function sample(state){
    const r=replay;
    if(!r || r.stopped)return null;
    if(!readLocal(state) || scope(state)!==r.revision || r.arrival!==state.arrival || state.tick<r.tick){
      r.stopped=true;r.status='Stopped · scene or clock changed';return null;
    }
    const {segment,anchor}=r,{legs,firstT,lastT}=segment;
    const time=firstT+(state.tick-r.tick)*1000/PLATE_HZ;
    r.time=Math.min(lastT,Math.round(time));
    if(time>lastT){r.stopped=true;r.status='Finished';return null;}
    let lo=0,hi=legs.length-1;
    while(lo<hi){
      const middle=(lo+hi)>>>1;
      if(legs[middle].end<time)lo=middle+1;else hi=middle;
    }
    const leg=legs[lo];
    if(leg.skip){r.status='Gap · '+leg.skip;return null;}
    const fraction=Math.min(leg.ticks,Math.max(0,Math.round((time-leg.t)*PLATE_HZ/1000)))/leg.ticks;
    const east=(leg.xMm+fraction*leg.dxMm)*unitsPerMetre/1000;
    const south=(leg.zMm+fraction*leg.dzMm)*unitsPerMetre/1000;
    const [dx,dz]=[[east,south],[-south,east],[-east,-south],[south,-east]][anchor.turn];
    r.status=leg.breakAfter?'Speed-limited fit · break at endpoint':'Plate Runner fit';
    return {id:'local:traversal-replay',ghost:true,x:anchor.x+dx,y:court.floor-anchor.height,z:anchor.z+dz};
  }
  function inspect(){
    if(!replay)return null;
    const {segment,anchor,...summary}=replay;
    return {...summary,anchor:{...anchor},errorMm:segment.maxError};
  }
  return {begin,install,sample,inspect,remove(){replay=null;}};
}

export function placeTraversal(ctx,row,segment,index,back,onClose){
  const scene=ctx.traversalScene,visit=scene.begin();
  let active;
  ctx.edit('Scene X height Z turn · east +X, south +Z · '+unitsPerMetre+' units/m',visit.initial,text=>{
    if(!active())return;
    scene.install(visit,row,segment,index,sceneAnchor(text));
    ctx.returnTo3D();
  },back,onClose());
  active=ctx.currentVisit();
}

export function replayMenu(ctx,home){
  const scene=ctx.traversalScene,r=scene.inspect();
  if(!r)return home();
  const {x,height,z,turn}=r.anchor;
  ctx.show({id:'traversal-in-scene',title:'Local traversal replay',back:home,
    description:[r.status+' · '+r.time+' ms · segment '+(r.index+1),r.id,
      'Anchor '+[x,height,z].join(' ')+' · quarter-turns '+turn,'Scene '+r.revision,
      'Isolated level fit · maximum error '+r.errorMm+' mm · no traversal credit'].join('\n'),
    items:[{id:'return',label:'Return to 3D',run:ctx.returnTo3D},
      {id:'stop',label:'Remove replay',run:()=>{scene.remove();return home();}}]});
}
