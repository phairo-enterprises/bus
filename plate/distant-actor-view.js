// One observation interval is a quarter of a second at the world tick rate.
// Only the display carries these samples; seats, collisions and map storage
// retain the simulation pose. Keep the floor height across stacked decks.
export const observationTicks=30;
const cell=16,runPerTick=4,reconcileTicks=24;
const grid=value=>cell*Math.round(value/cell);
const finitePosition=(x,y,z)=>Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z);
const position=p=>({x:p.x,y:p.y,z:p.z});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

export function distantObservation(from,to,tick,duration=observationTicks,exit=null){
  return {tick,duration,x:grid(from.x),y:from.y,z:grid(from.z),
    dx:to.x-from.x,dy:to.y-from.y,dz:to.z-from.z,
    status:distance(from,to)>.001?'walking':'standing',exit};
}

function observedPose(sample,tick){
  const elapsed=sample.status==='standing'?0:Math.min(1,Math.max(0,(tick-sample.tick)/Math.max(1,sample.duration)));
  return {x:sample.x+elapsed*sample.dx,y:sample.y+elapsed*sample.dy,z:sample.z+elapsed*sample.dz};
}
function runTo(from,to,ticks,length=distance(from,to)){
  const step=Math.max(0,ticks)*runPerTick;
  if(length<=step)return to;
  const t=step/length;
  return {x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t,z:from.z+(to.z-from.z)*t};
}

// The shared Jungle keeps its map and roster identity across exterior toggles.
// Only simulated residents and parked World bodies belong to the exterior.
const exteriorBody=peer=>peer.kind==='approximation' || peer.kind==='parked';
export function createDistantActorView(){
  let tracks=new Map(),lastMap,lastTick;
  function update(poses,map,tick,eye,range,fromWorld,secondaryEye,departures,showExterior=true){
    const visible=track=>showExterior || !track || !exteriorBody(track.peer)?track:undefined;
    if(!Number.isFinite(tick)){
      if(showExterior)return poses;
      tracks=new Map([...tracks].filter(([,track])=>visible(track)));
      return poses.filter(peer=>!exteriorBody(peer));
    }
    if(lastMap!==map || tick<lastTick){tracks.clear();lastTick=tick;}
    const elapsed=tick-(lastTick??tick),next=new Map(),result=[];
    for(const peer of poses){
      if(!showExterior && exteriorBody(peer))continue;
      // A local simulation already knows the full-resolution pose. The scope
      // can use that pose immediately, including the first sampled frame.
      if(peer.ghost || peer.id==null || peer.kind==='approximation' && (fromWorld || peer.vehicle || !peer.farMotion) ||
         !finitePosition(peer.x,peer.y,peer.z)){
        result.push(peer);continue;
      }
      const old=visible(tracks.get(peer.id));
      const seed=!old && fromWorld?.map===map?visible(fromWorld.tracks?.get(peer.id)):null;
      const previous=old??seed;
      const far=peer.wireCoarse || !fromWorld && distance(peer,eye)>range && (!secondaryEye || distance(peer,secondaryEye)>range);
      let sample,receipt,target=peer;
      if(far){
        sample=peer.farMotion;
        if(!sample){
          // Network seats may report just a pose. Interpolate the last two
          // received sectors and hold at their end until a fresh observation.
          receipt=old?.receipt;sample=old?.sample;
          if(!receipt || tick-receipt.tick>=observationTicks){
            const current={x:grid(peer.x),y:peer.y,z:grid(peer.z),tick};
            const from=receipt && distance(receipt,current)<=cell*8?receipt:current;
            sample=distantObservation(from,current,tick);
            receipt=current;
          }
        }
        target=observedPose(sample,peer.farMotion?(peer.farClock??tick):tick);
        // A sector chord across a slope, a bend or a vehicle transfer can
        // leave the actual surface. Use the known route in those intervals.
        if(peer.kind==='approximation' && (sample.dy || target.y!==peer.y ||
          Math.abs((peer.x-sample.x)*sample.dz-(peer.z-sample.z)*sample.dx)>.001 ||
          !sample.dx && !sample.dz && (peer.x!==sample.x || peer.z!==sample.z))){
          result.push(peer);continue;
        }
      }
      // A scope starts at the same visible point as the outer view. A
      // changed world or an explicit long-distance relocation starts anew.
      let correction,span,display=target;
      const parking=previous && previous.peer.parkedIn!==peer.parkedIn;
      if(previous && (far || !previous.resolved || parking) && (span=distance(previous.pose,target))<=cell*8){
        if(far){
          display=runTo(previous.pose,target,elapsed,span);
        }else{
          correction=(!parking && old?.correction)||{tick,x:previous.pose.x-peer.x,y:previous.pose.y-peer.y,z:previous.pose.z-peer.z};
          const remaining=Math.max(0,1-(tick-correction.tick)/reconcileTicks);
          if(remaining && (correction.x || correction.y || correction.z)){
            display={x:peer.x+correction.x*remaining,y:peer.y+correction.y*remaining,z:peer.z+correction.z*remaining};
          }
        }
      }
      if(far || display!==target || fromWorld || peer.liveSeat){
        // Sampled and corrected poses are already independent. A direct
        // seat still needs a snapshot before a later receipt can move the peer.
        next.set(peer.id,{pose:display===peer?position(peer):display,sample,receipt,correction,resolved:!far && display===target,
          exit:far?sample.exit:display===target?null:previous?.exit,peer});
      }
      result.push(display===peer?peer:{...peer,x:display.x,y:display.y,z:display.z});
    }
    // A known doorway can finish the visible exit after the authoritative
    // resident has entered its next space. Missing network seats without a
    // departure receipt are removed immediately.
    for(const exit of departures??[]){
      if(next.has(exit.id))continue;
      const prior=tracks.get(exit.id)??(fromWorld?.map===map && fromWorld.tracks?.get(exit.id));
      if(visible(prior) && distance(prior.pose,exit)<=cell*8)tracks.set(exit.id,{...prior,exit});
    }
    tracks.forEach((old,id)=>{
      if(!old.exit || next.has(id) || !visible(old) || poses.some(p=>p.id===id))return;
      const pose=runTo(old.pose,old.exit,elapsed);
      if(pose===old.exit)return;
      next.set(id,{...old,pose});
      result.push({...old.peer,...pose});
    });
    tracks=next;lastMap=map;lastTick=tick;
    return result;
  }
  return {update,snapshot:()=>({map:lastMap,tracks})};
}
