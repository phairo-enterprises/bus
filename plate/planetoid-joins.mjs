// Planetoid seed v0: authored docking/collision and MAX traversal supply the inputs.
// An arrival is an intact world-space pose, velocity, movement state, and fluid ID.
// Ports and bands refer to authored pieces, not voxel faces.
const key=(port,band)=>JSON.stringify([port,band]);

// Membership must be evaluated at each native boundary crossing, not just at
// the end of a frame: a fast body may pass through an entire thin volume.
export function fluidAtCrossing(currentId, members) {
  const occupied=new Map(members.map(fluid=>[fluid.id,fluid]));
  let active=occupied.get(currentId);
  if(!active && occupied.size>1)
    return {kind:'ambiguous',candidateIds:[...occupied.keys()].sort()};
  active ??= occupied.values().next().value;
  if(!active)return {kind:'zero-g',id:null,down:null,strength:0};
  // The caller replaces the acceleration field only. Do not rotate the body
  // or its velocity; down is fixed for this particular authored volume.
  return {kind:'fluid',id:active.id,down:active.down,strength:active.strength};
}

// candidates represent actual, geometrically fitted seams. Each window is an
// authored usable input band, with real arrivals spanning it. The native
// replay adapter owns all movement, collision, and capability decisions.
// A successful replay must report reaching a named *exit* of the next piece,
// with an actual outgoing arrival band. Touching the entrance is insufficient.
export async function compilePlanetoidJoins(candidates,{replay}) {
  const links=[],unresolved=[],rejected=[];
  for(const candidate of candidates) {
    const {id,fromPort,inPort,windows}=candidate;
    for(const window of windows) {
      if(!window.samples?.length || !['usable','precision'].includes(window.kind)) {
        rejected.push({id,band:window.id,reason:'missing-authored-arrival-window'});
        continue;
      }
      if(window.kind==='precision' && candidate.precision!==true) {
        rejected.push({id,band:window.id,reason:'unmarked-precision'});
        continue;
      }
      const samples=[];
      for(const arrival of window.samples)
        samples.push(await replay({candidate,arrival,fluidAtCrossing}));
      const handoffs=samples.flatMap(result=>result?.kind==='ambiguous'?
        [result,...(result.ambiguousHandoffs??[])]:result?.ambiguousHandoffs??[]);
      if(handoffs.length||samples.some(result=>result?.kind==='ambiguous')) {
        unresolved.push({id,band:window.id,handoffs});
        continue;
      }
      const first=samples[0];
      // Do not merge samples when they go to different exits or outgoing
      // bands. Supply narrower authored windows if they are independently usable.
      if(!first || first.exitId==null || first.arrivalBand==null ||
        !samples.every(result=>result?.kind==='exit' && result.exitId===first.exitId &&
          result.arrivalBand===first.arrivalBand)) {
        rejected.push({id,band:window.id,reason:'window-does-not-carry-to-next-exit'});
        continue;
      }
      if(window.kind==='usable' && (
        !window.samples.every(sample=>Number.isFinite(sample.speed)&&Number.isFinite(sample.heading)) ||
        new Set(window.samples.map(sample=>sample.speed)).size<2 ||
        new Set(window.samples.map(sample=>sample.heading)).size<2
      )) {
        rejected.push({id,band:window.id,reason:'no-observed-range-in-speed-and-heading'});
        continue;
      }
      links.push({id,fromPort,inPort,fromBand:window.id,toPort:first.exitId,
        toBand:first.arrivalBand,kind:window.kind,
        requirement:window.requirement??null,sampleCount:samples.length});
    }
  }
  return {links,unresolved,rejected};
}

// The NPC discovers links as it travels. Route choices originate at its
// actual exit and arrival band; a link never creates its reverse.
export function planetoidRoutes(links) {
  const outgoing=new Map();
  for(const link of links) {
    const k=key(link.fromPort,link.fromBand);
    if(!outgoing.has(k))outgoing.set(k,[]);
    outgoing.get(k).push(link);
  }
  return (npc,{port,band},canExecute)=> (outgoing.get(key(port,band))??[])
    .filter(link=>{
      if(link.kind==='precision' || link.requirement!=null)
        return canExecute?.(npc,link)===true;
      return true;
    });
}

// A seed exposes traversable links, not settlements. NPCs only record a link
// after a completed traversal. The economy/plate simulation can read visits
// and discoveries without relying on untraveled candidate geometry.
export function createPlanetoidDiscovery(links,canExecute) {
  const choicesFor=planetoidRoutes(links),discovered=new Map(),visits=new Map();
  function options(npc,arrival) { return choicesFor(npc,arrival,canExecute); }
  function complete(npc,arrival,chosen,actualExit) {
    if(!options(npc,arrival).includes(chosen) ||
      actualExit?.port!==chosen.toPort || actualExit?.band!==chosen.toBand) return false;
    const id=key(chosen.toPort,chosen.toBand);
    if(!discovered.has(npc.id))discovered.set(npc.id,new Set());
    discovered.get(npc.id).add(id);
    visits.set(id,(visits.get(id)??0)+1);
    return true;
  }
  return {
    options,complete,
    discoveries:npcId=>[...(discovered.get(npcId)??[])].map(id=>JSON.parse(id)),
    visitsAt:(port,band)=>visits.get(key(port,band))??0
  };
}
