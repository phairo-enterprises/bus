const empty=[];
function sameVisibleBodies(a=empty,b=empty){
  if(a===b)return true;
  if(a.length!==b.length)return false;
  for(let i=0;i<a.length;i++){
    const p=a[i],q=b[i];
    if(p.id!==q.id || p.x!==q.x || p.y!==q.y || p.z!==q.z || p.name!==q.name || p.kind!==q.kind ||
      p.rank!==q.rank || p.parkedIn!==q.parkedIn || p.ghost!==q.ghost || p.band!==q.band)return false;
  }
  return true;
}

// A courtyard can share the player's machine with its durable world host.
// Its simulation continues on every tick. Only stationary display frames
// coast; camera tracking and the far cache get regular opportunities to paint.
export function courtyardCadence(){
  let last,peers,markers,activeUntil=0;
  return function displayInterval(time,state,view,overlay){
    const a=state.actor;
    // Sandbox inhabitants keep walking on simulation ticks. Sample them on
    // the idle paints so their patrols do not hold a stationary view at full rate.
    const confirmed=(state.peers??empty).filter(body=>!body.approximate);
    const values=[state.map,state.arrival,a.x,a.y,a.z,a.lookX,a.lookZ,a.facing,a.color,state.selectedDeviceId,state.nearDeviceId,
      ...view,...overlay];
    if(!last || values.some((v,i)=>v!==last[i]) || !sameVisibleBodies(peers,confirmed) || !sameVisibleBodies(markers,state.markers)){
      last=values;peers=confirmed;markers=state.markers;
      activeUntil=time+350;
    }
    return time<activeUntil?0:1000/15;
  };
}
