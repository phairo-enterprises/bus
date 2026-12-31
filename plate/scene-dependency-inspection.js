import {dependencyContent,layoutKey,movementReference,resolveWorkshopReference,
  sceneDigest,sceneMap,workshopSourceKey,pinReferences,resolveScenePins,sceneGeometryRevision} from './scene-dependencies.js';
import {nativeLayouts,readNativeGeometry} from './native-replay-geometry.js';
import {sceneEnvironment} from './scene-environment.js';
import {matchesEnvironment,priorEnvironments} from './world-drive-history.js';
import {resolvePinSet} from './minimap-pins.js';
import {MOVEMENT_COMPONENTS,compileMovement} from './plate-movement.js';
import {nativeRecordingTick} from './native-movement-history.js';
import {nativeReplayIdentity,runnerReplayComponent,continuousReplayComponent} from './native-exact-replay.js';
import {readClassicRecorder} from '../world/classic-recorder.js?v=local-world-20261202-2';

const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const reason=check=>{try{check();}catch(error){return error.message;}};
const list=value=>Array.isArray(value)?value:[];
const missing='Missing reference';

// A recording describes the historical environment, even after a working
// replacement. Never infer the recording's map from the enclosing room.
function recordingReferences(scene,rows){
  if(scene.format==='wf-local-scene-1'){
    const error=reason(()=>readClassicRecorder(scene,{playback:true}));
    rows.push({kind:'recording',id:'Classic · '+scene.session.format,revision:sceneDigest([scene.session,scene.sharedPlate?.recorderEnd,
      scene.sharedPlate?.recorderThroughTick,scene.sharedPlate?.recorderRoom]),error,
      detail:scene.session.checkpoints.length+' checkpoints · '+scene.session.receipts.length+' receipts'});
  }
  const native=scene.sharedPlate?.nativeRecording;
  if(native===undefined)return;
  const error=reason(()=>{
    if(nativeRecordingTick(native)>scene.session.tick)throw Error('Recording extends beyond the saved scene.');
  });
  rows.push({kind:'recording',id:native?.format??'Native',revision:sceneDigest(native),error,
    detail:list(native?.details).length+' detailed ticks · '+list(native?.checkpoints).length+' checkpoints'});
  if(native?.format!=='wf-courtyard-movement-2')return;
  const exact=native.exact,identity=exact?.identity,expected=nativeReplayIdentity();
  for(const field of ['environment','component','numeric']){
    const ref=identity?.[field],actual=expected[field];
    rows.push({kind:'historical',id:field+' · '+(ref?.mapId??ref?.id??'native'),
      revision:ref?.revision??(ref?sceneDigest(ref):null),
      detail:'Recorded '+JSON.stringify(ref??null)+' · Supported '+JSON.stringify(actual),
      error:equal(ref,actual) || (field==='environment' && ref && priorEnvironments(actual).some(prior=>equal(ref,prior)))?
        undefined:'Unavailable historical '+field});
  }
  const limit=expected.numeric.hz*30;
  if(!Array.isArray(exact?.steps)||!Array.isArray(exact?.collisions)||
     exact.steps.length>limit||exact.collisions.length>limit){
    rows.push({kind:'historical',id:'Native replay',error:'Missing or invalid steps or collision table.'});
    return;
  }
  const inputs=new Set(list(native.details).map(row=>row?.[0])),steps=new Set(),used=new Map();
  const collisions=new Map(),ambiguous=new Set(),boundaries=new Map(),layouts=nativeLayouts(exact);
  const programs=new Set();
  for(const item of exact.collisions){
    if(collisions.has(item?.digest))ambiguous.add(item?.digest);
    collisions.set(item?.digest,item?.data);
  }
  for(const step of exact.steps){
    const tick=step?.tick;
    steps.add(tick);
    if(!inputs.has(tick))rows.push({kind:'historical',tick,id:'Tick '+tick,error:'Missing retained input.'});
    if(step?.boundary){
      if(!boundaries.has(step.boundary))boundaries.set(step.boundary,tick);
      continue;
    }
    if(step && Object.hasOwn(step,'component')){
      const ref=step.component,key=JSON.stringify(ref);
      if(!programs.has(key)){
        programs.add(key);
        const continuous=continuousReplayComponent();
        const supported=ref?.id===continuous.id && ref?.revision===continuous.revision?continuous:runnerReplayComponent(ref?.abilities);
        rows.push({kind:'historical',tick,id:'component · '+(ref?.id??'unknown'),revision:ref?.revision,
          detail:'Recorded '+key,error:!supported || !equal(ref,supported)?'Unavailable historical component':undefined});
      }
    }
    const digest=step?.collision;
    if(!used.has(digest))used.set(digest,tick);
  }
  for(const [message,tick] of boundaries)
    rows.push({kind:'historical',tick,id:'Recorded boundary at tick '+tick,error:String(message)});
  for(const tick of inputs)if(!steps.has(tick))rows.push({kind:'historical',tick,id:'Tick '+tick,error:'Missing replay step.'});
  const checked=new Map();
  for(const [digest,tick] of used){
    const data=collisions.get(digest),layout=data?.layout;
    let error;
    if(!data)error='Missing collision geometry.';
    else if(ambiguous.has(digest))error='Ambiguous collision geometry.';
    else if(sceneDigest(data)!==digest)error='Changed collision geometry.';
    else if(layout!==undefined && checked.get(layout)?.error)error='Unavailable collision layout '+layout+'.';
    else {
      error=reason(()=>readNativeGeometry(data,identity?.environment?.mapId,layouts));
      if(layout!==undefined && !checked.has(layout)){
        const issue=layouts.get(layout)?.resolved?undefined:error;
        const row={kind:'collision-layout',tick,id:'Layout at tick '+tick,revision:layout,error:issue};
        checked.set(layout,row);rows.push(row);
      }
    }
    rows.push({kind:'collision',tick,id:'First use at tick '+tick,revision:digest,error,
      detail:layout===undefined?'Inline geometry':'Layout '+layout});
  }
}

export function inspectSceneDependencies(scene,{movement,library=[]}={}){
  const rows=[],m=scene.dependencies,mapId=sceneMap(scene.app);
  if(scene.dependencyVersion!==1||m?.format!=='max-scene-dependencies'||m.version!==1){
    const legacy=scene.dependencyVersion===undefined&&m===undefined;
    rows.push({kind:'manifest',id:mapId,error:legacy?'Legacy scene · revisions unrecorded':'Missing or unsupported dependency manifest.'});
    recordingReferences(scene,rows);
    return rows;
  }
  const environment=sceneEnvironment(mapId),layout=layoutKey(scene.app);
  rows.push({kind:'map',id:m.environment?.mapId??mapId,revision:m.environment?.revision,
    detail:'Installed '+mapId+' · '+environment.revision,
    error:!matchesEnvironment(m.environment,environment)?'Unavailable map revision.':undefined});
  rows.push({kind:'layout',id:mapId,revision:m.layout,error:m.layout!==layout?'Changed saved city or plate layout.':undefined,
    detail:'Observed '+layout+' · Gravity '+(m.gravity?'on':'off')+' · Geometry '+sceneGeometryRevision(m)});
  if(typeof m.gravity!=='boolean')rows.push({kind:'manifest',id:'Gravity',error:'Missing gravity setting.'});
  const move=m.movement;
  const available=move?.external?[movement,...library.map(entry=>entry.source)]:
    (Object.hasOwn(MOVEMENT_COMPONENTS,move?.id)?[move.id]:[]);
  const source=available.find(value=>{
    if(!value||Boolean(move?.external)!==(typeof value==='object'))return false;
    const ref=movementReference(value);
    return ref.id===move.id&&ref.revision===move.revision;
  });
  rows.push({kind:'component',id:move?.id??missing,revision:move?.revision,source,
    error:!source?'Missing movement component revision.':undefined,
    detail:move?.external?(source&&source!==movement?'Library · equip before Resume':'External component'):'Built-in component'});
  if(!Array.isArray(m.workshop)||!Array.isArray(m.plates))rows.push({kind:'manifest',id:'Workshop',error:'Missing document list.'});
  const packages=new Map(),refs=new Set();
  for(const row of list(m.plates)){
    const id=workshopSourceKey(row);
    if(packages.has(id))rows.push({kind:'manifest',id,error:'Duplicate workshop document.'});
    packages.set(id,row);
  }
  for(const ref of list(m.workshop)){
    const id=ref?.id,row=packages.get(id);
    const error=refs.has(id)?'Duplicate workshop reference.':reason(()=>resolveWorkshopReference(ref,row));
    refs.add(id);
    rows.push({kind:'workshop',id:id??missing,revision:ref?.revision,error,source:error?null:row,
      detail:row?'Package '+row.packet?.source?.revision+' · '+row.packet?.document?.name+' · Observed '+sceneDigest(row):''});
  }
  for(const [id] of packages)if(!refs.has(id))rows.push({kind:'manifest',id,error:'Unreferenced workshop document.'});
  if(m.pins!==undefined || m.pinReferences!==undefined){
    let packet;
    const error=reason(()=>{packet=resolveScenePins(m,mapId);});
    const basis=m.pinReferences?.sourceGeometry??m.pinReferences?.geometry;
    if(basis && basis!==sceneGeometryRevision(m))rows.push({kind:'historical',id:'Pin geometry',revision:basis,
      error:'Pin source geometry differs from the working layout. Visibility may differ.'});
    rows.push({kind:'pins',id:mapId,revision:m.pinReferences?.revision??(m.pins?sceneDigest(m.pins):null),
      error,source:packet,detail:list(m.pins?.pins).length+' pins · Angle '+(m.pins?.angle??'unknown')+' radians'});
  }
  if(dependencyContent(m)!==m.content)rows.push({kind:'manifest',id:'Reference digest',revision:m.content,
    error:'Changed workshop references, gravity, component or pin set. Original set unverifiable.'});
  recordingReferences(scene,rows);
  return rows;
}

// Only replace a working dependency. The complete snapshot, including its
// historical recording and exact input proofs, stays in the original file.
export function stageSceneDependency(scene,{kind,id},value){
  const next=structuredClone(scene),m=next.dependencies,mapId=sceneMap(next.app);
  if(next.dependencyVersion!==1||m?.format!=='max-scene-dependencies'||m.version!==1)
    throw Error('A supported scene manifest is required.');
  if(dependencyContent(m)!==m.content)throw Error('Reference digest changed. Reopen the original before replacing a dependency.');
  if(kind!=='pins'){
    const packet=resolveScenePins(m,mapId);
    if(packet && !m.pinReferences)m.pinReferences=pinReferences(packet,m);
  }
  if(kind==='map')m.environment=sceneEnvironment(mapId);
  else if(kind==='component'){
    compileMovement(typeof value==='string'?MOVEMENT_COMPONENTS[value]:value);
    m.movement=movementReference(value);
  }else if(kind==='pins'){
    m.pins=resolvePinSet(value,mapId);
    m.pinReferences=pinReferences(m.pins,m);
  }else if(kind==='workshop'){
    const index=m.workshop.findIndex(ref=>ref?.id===id);
    if(index<0)throw Error('Missing workshop reference '+id+'.');
    const ref={id:workshopSourceKey(value),revision:sceneDigest(value)};
    if(m.workshop.some((row,i)=>i!==index&&row?.id===ref.id))throw Error('Duplicate workshop reference '+ref.id+'.');
    resolveWorkshopReference(ref,value);
    m.workshop[index]=ref;
    const i=m.plates.findIndex(row=>workshopSourceKey(row)===id);
    m.plates[i<0?m.plates.length:i]=structuredClone(value);
  }else throw Error('Historical and unsupported dependencies cannot be replaced.');
  if(m.pinReferences && (kind==='workshop'||kind==='map')){
    const geometry=sceneGeometryRevision(m);
    if(m.pinReferences.geometry!==geometry){
      m.pinReferences.sourceGeometry??=m.pinReferences.geometry;
      m.pinReferences.geometry=geometry;
    }
  }
  m.content=dependencyContent(m);
  return next;
}
