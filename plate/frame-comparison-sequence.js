import {createSavedSceneRecording} from './saved-scene-recording.js';
import {captureComparison,readComparison} from './frame-comparison.js';
import {comparisonArchive,decodeComparison,encodeComparison,MAX_COMPARISON_BYTES} from './frame-comparison-record.js';
import {replayDigest} from './replay-digest.js';

const retained=new WeakMap();
const modes=['checkpoint','detail','exact'];
const isDigest=value=>typeof value==='string' && /^[a-f0-9]{64}$/.test(value);
const identified=value=>typeof value==='string' && value.trim().length>0;

function selection(text){
  const tokens=text.trim().split(/(?:\s*,\s*|\s+)/);
  if(!tokens.every(t=>/^\d+$/.test(t)))throw Error('Enter whole recorded ticks separated by spaces or commas.');
  const ticks=tokens.map(Number);
  if(!ticks.every(Number.isSafeInteger) || new Set(ticks).size!==ticks.length)
    throw Error('Choose distinct recorded ticks.');
  // The v1 pair header retains the exact requested order in every member.
  if(ticks.join(',').length>512)throw Error('The tick list exceeds the comparison metadata limit of 512 characters.');
  return ticks;
}

// Validate all selected ticks before allocating a renderer. Neither inferred
// inputs nor a nearby checkpoint can silently supply a missing exact sample.
export function planSequence(selected,text){
  const ticks=selection(text),scene=structuredClone(selected);
  const recording=createSavedSceneRecording(scene);
  const frames=ticks.map(tick=>{
    const frame=recording.inspect(tick);
    if(frame.tick!==tick || !frame.room || !frame.actor || !modes.includes(frame.mode))
      throw Error('Tick '+tick+' has no exact recorded pose. '+(frame.dependency??frame.label));
    return frame;
  });
  return {scene,frames,hz:recording.hz,ticks:ticks.join(','),sha256:replayDigest(JSON.stringify(scene))};
}

function checkCamera(camera){
  const keys=['near','far','fov','aspect','projectionX','projectionY','offsetX','offsetY'];
  for(const vector of ['eye','right','up','forward'])for(const axis of 'XYZ')keys.push(vector+axis);
  if(!identified(camera?.view) || !keys.every(key=>Number.isFinite(camera[key])) || camera.near<=0 ||
    camera.far<=camera.near || !camera.projectionX || !camera.projectionY)
    throw Error('The replay camera basis is incomplete.');
}

function capturePair(plan,frame,renderer,state,source,id,index){
  const map=state.map;
  if(state.tick!==frame.tick || !Object.keys(frame.actor).every(key=>state.actor[key]===frame.actor[key]))
    throw Error('The replay target does not match the selected pose.');
  const pose=()=>JSON.stringify([state.tick,state.mapId,map.room?.signature??map.worldLayout?.signature,
    state.actor,state.worldActivity]);
  const initial=pose();
  let first,count=0;
  function checkPass(mode,camera){
    if(mode!==['fields','sphere'][count++])throw Error('Expected one Fields pass followed by one Outer sphere pass.');
    if(state.tick!==frame.tick || map!==state.map || state.mapId!==map.id || initial!==pose())
      throw Error('Replay scene changed between passes.');
    checkCamera(camera);
    const value=JSON.stringify(camera);
    if(mode==='fields')first=value;
    else if(first!==value)throw Error('Replay camera changed between passes.');
  }
  const pair=captureComparison(renderer,state,{reducedMotion:true,avatarHud:false,scoped:false},{...source,checkPass});
  const record=readComparison(pair);
  Object.assign(record.metadata.effective,{
    sequenceId:id,sequenceIndex:index,sequenceTicks:plan.ticks,sceneSha256:plan.sha256,
    replayFormat:plan.scene.format,replayHz:plan.hz,replayRoom:frame.room,
    replaySource:frame.source,replayMode:frame.mode,poseSha256:replayDigest(initial),
    replayScope:'Recorded body in the isolated replay view. No historical camera or device performance measured.',
    replayLayout:source.replayLayout??null,replayDependency:frame.dependency??null
  });
  return record;
}

function checkMember(record,index,summary){
  const {metadata:m,width,height}=record,e=m.effective;
  checkCamera(m.camera);
  if(!e || !isDigest(e.sceneSha256) || !isDigest(e.poseSha256) ||
    ![m.mapId,m.environmentRevision,e.sequenceId,e.replayRoom,e.replayFormat].every(identified) ||
    !Number.isSafeInteger(e.replayHz) || e.replayHz<=0 ||
    typeof e.sequenceTicks!=='string' || e.sequenceIndex!==index ||
    !['classic','native'].includes(e.replaySource) || !modes.includes(e.replayMode))
    throw Error('Incomplete replay comparison source.');
  const head=summary??{id:e.sequenceId,sha256:e.sceneSha256,ticks:selection(e.sequenceTicks),
    width,height,capturedAt:m.capturedAt,format:e.replayFormat,hz:e.replayHz};
  if(head.id!==e.sequenceId || head.sha256!==e.sceneSha256 || head.ticks.join(',')!==e.sequenceTicks ||
    head.ticks[index]!==m.tick || head.format!==e.replayFormat || head.hz!==e.replayHz ||
    head.width!==width || head.height!==height)throw Error('Sequence ticks, dimensions or replay sources disagree.');
  return head;
}

function finish(blobs,head){
  if(!head || blobs.length!==head.ticks.length)throw Error('Incomplete comparison sequence.');
  const packages=Object.freeze(blobs.slice());
  const info={...head,ticks:Object.freeze(head.ticks)};
  retained.set(packages,{capturedAt:head.capturedAt,width:head.width,height:head.height,ticks:info.ticks});
  return Object.freeze({...info,packages,open:index=>decodeComparison(packages[index])});
}

export async function captureSequence(plan,presentation,describe,current){
  const blobs=[],id=crypto.randomUUID();
  let head,total=0;
  for(const [index,frame] of plan.frames.entries()){
    if(!current())throw Error('Replay capture closed.');
    const record=await presentation.compareFrame(frame,(renderer,state,canvas,replayLayout)=>
      capturePair(plan,frame,renderer,state,{...describe(state,canvas),replayLayout},id,index),current);
    head=checkMember(record,index,head);
    if(record.width*record.height*12*plan.frames.length>MAX_COMPARISON_BYTES)
      throw Error('Choose fewer ticks or a smaller view to fit the comparison byte limit.');
    const blob=await encodeComparison(record);
    total+=blob.size;
    if(total>MAX_COMPARISON_BYTES)throw Error('Sequence exceeds the comparison byte limit.');
    blobs.push(blob);
  }
  if(!current())throw Error('Replay capture closed.');
  return finish(blobs,head);
}

// Each member is an ordinary verified .maxframe. Decode one at a time so
// reopening a sequence does not keep every uncompressed image in memory.
export async function decodeSequence(blobs){
  if(!Array.isArray(blobs) || !blobs.length || blobs.length>256 ||
    !blobs.every(blob=>blob instanceof Blob) || blobs.reduce((n,blob)=>n+blob.size,0)>MAX_COMPARISON_BYTES)
    throw Error('Invalid comparison sequence size.');
  const packages=blobs.slice();
  let head;
  for(const [index,blob] of packages.entries())head=checkMember(await decodeComparison(blob),index,head);
  return finish(packages,head);
}

export function sequenceStore(browser=window){
  return comparisonArchive(browser,'max.frame-comparison-sequences',packages=>{
    const info=retained.get(packages);
    if(!info)throw Error('Only a complete verified sequence can be saved.');
    return info;
  },decodeSequence);
}
