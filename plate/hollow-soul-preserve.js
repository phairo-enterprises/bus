const prefix='quiet-station/';
const directions=new Set(['north','south','east','west']);
const directionLabel=id=>id[0].toUpperCase()+id.slice(1);

function point(position) {
  if (!Number.isFinite(position?.u) || !Number.isFinite(position?.v)) throw Error('Quiet Station did not supply a position.');
  return {x:position.u,y:position.v};
}

// Movement in Preserve is constrained by the current journey and receiver.
// These are the same conditions the local campaign checks on each command.
function controls(state) {
  const {room,route,position,receiver}=state;
  const actions=[];
  const add=(action,label)=>actions.push({action,label});
  const move=id=>add(id,directionLabel(id));
  if (state.canTakeAddress) add('take-address','Offer to take Nell’s address to Tovan');
  if (route) {
    if (!route.finished && route.direction && !route.ready) move(route.direction);
    if (!route.finished && route.ready) {
      if (route.waterline) add(route.command,route.verb);
      else if (route.exchange) add('talk','Speak with Nell');
      else add('cross','Enter '+route.label);
    }
  } else if (room==='campaign:regulator') {
    if (position.u>326) move('west');
    if (position.u<334) move('east');
    if (state.release) add('release',state.release);
    if (state.exitOpen && state.canCross) add('cross','Enter the dry exit');
  } else if (room==='campaign:dry-exit') {
    if (position.u>receiver.u) move('west');
    if (position.u<receiver.u) move('east');
    if (position.v>receiver.v) move('south');
    if (position.v<240) move('north');
    if (state.canInspect) add('inspect','Inspect the receiver');
  }
  return actions;
}

function objective(state) {
  const {route,position,receiver}=state;
  if (route?.waterline) return route.objective;
  if (route?.finished) return 'Provisional return complete.';
  if (route?.exchange) return route.ready?'Speak with Nell.':'Walk west to Nell in Highfold.';
  if (route) return route.ready?'Cross to '+route.label+'.':'Walk '+route.direction+' to the doorway for '+route.label+'.';
  if (state.room==='campaign:regulator') {
    if (!state.exitOpen) return state.release?'Activate the verified circuit release.':'Walk east to the release marker.';
    return state.canCross?'Enter the dry exit through the inner passage.':(position.u>330?'Walk west':'Walk east')+' to the inner passage.';
  }
  if (state.room!=='campaign:dry-exit') return '';
  if (state.canInspect) return 'Inspect the receiver.';
  if (position.u!==receiver.u) return (position.u>receiver.u?'Step west':'Step east')+' to line up with the receiver.';
  return 'Walk south to the receiver.';
}

function project(state) {
  const {scene,revision,inspection,returnReceipt}=state;
  if (!Number.isSafeInteger(revision) || !scene?.room || state.room!==scene.room.id || !Number.isFinite(scene.avatar?.heading)) {
    throw Error('Quiet Station did not supply its accepted scene.');
  }
  // scene coordinates include the original translation or rotation onto the
  // current room. The raw body position is in a different plane.
  const polygon=scene.room.polygon.map(point);
  const xs=polygon.map(p=>p.x),ys=polygon.map(p=>p.y);
  const landmarks=scene.markers.map(marker=>({id:marker.id,label:marker.label,...point(marker.position)}));
  for (const contact of scene.contacts) {
    const vertices=contact.polygon.map(point);
    if (!vertices.length) continue;
    const n=vertices.length;
    landmarks.push({id:contact.id,label:state.route?.label || 'Inner passage',
      x:vertices.reduce((sum,p)=>sum+p.x,0)/n,y:vertices.reduce((sum,p)=>sum+p.y,0)/n});
  }
  const shutter=scene.shutter;
  const bike=scene.bike;
  const actions=controls(state);
  const choices=actions.filter(({action})=>!directions.has(action));
  const use=choices.length===1?choices[0].action:null;
  const records=[];
  if (inspection) records.push({label:'Receiver inspection · r'+inspection.revision,revision:inspection.revision,
    lines:[{text:inspection.text}]});
  if (returnReceipt?.complete) records.push({label:'Provisional return · r'+returnReceipt.revision,revision:returnReceipt.revision,
    lines:[{text:returnReceipt.actionID}]});
  const details=[objective(state),'Player ('+state.position.u+', '+state.position.v+') · r'+revision,
    'Circuit '+state.circuit+' · Outer shutter '+(state.exitOpen?'open':'closed'),
    'Preserve credits: '+state.creditCount].filter(Boolean);
  return {revision,room:state.room,roomLabel:scene.room.label,avatar:{...point(scene.avatar.position),facing:scene.avatar.heading,name:state.actorID},
    bounds:{minX:Math.min(...xs),maxX:Math.max(...xs),minY:Math.min(...ys),maxY:Math.max(...ys)},
    editionLocalGeometry:true,editionPolygon:polygon,landmarks,editionDetails:details,records,
    editionActions:use?[...actions,{action:'interact',label:'Use',shortcut:true}]:actions,
    mode:state.mode || (scene.avatar.seated?'riding':'on-foot'),
    ...(bike?.room?{bike:{id:bike.id,room:bike.room,...(bike.visible?{...point(bike.position),facing:bike.heading}:{})}}:{}),
    ...(shutter?.edge?.length===2?{lowWalks:[{barred:!shutter.open,bar:{from:point(shutter.edge[0]),to:point(shutter.edge[1])}}]}:{}),
    ...(state.lines?.length?{conversation:{label:scene.room.label,lines:state.lines}}:{}),
    use};
}

export function createPreserveEdition({request}) {
  let view,pending;
  async function open(onRestore) {
    let state=await request(prefix+'state');
    while (state.phase==='loading') {
      if(Number.isSafeInteger(state.accepted) && Number.isSafeInteger(state.total))
        onRestore?.(state.accepted,state.total);
      await new Promise(resolve=>setTimeout(resolve,500));
      state=await request(prefix+'state');
    }
    if (state.phase) throw Error('Quiet Station could not restore the journal.');
    view=project(state);
    pending=null;
    return view;
  }
  async function submit() {
    const state=await request(prefix+pending.action,{method:'POST',headers:{
      'X-Preserve-Player':'1','X-Revision':String(pending.revision)}});
    view=project(state);
    pending=null;
    return view;
  }
  function input(action) {
    if (!view || pending || !view.editionActions.some(entry=>entry.action===action)) {
      throw Object.assign(Error('Quiet Station does not offer this command.'),{status:409});
    }
    pending={action:action==='interact'?view.use:action,revision:view.revision};
    return submit();
  }
  return {open,input,retry:()=>pending?submit():open()};
}
