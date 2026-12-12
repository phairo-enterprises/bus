import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory,IDBKeyRange} from 'fake-indexeddb';
import {comparisonStore,encodeComparison,decodeComparison} from '../plate/frame-comparison-record.js';
import {sequenceStore,decodeSequence} from '../plate/frame-comparison-sequence.js';
import {readComparison} from '../plate/frame-comparison.js';
import {sceneCatalog} from '../world/scene-catalog.js';
import {parseSceneSnapshot} from '../world/scene-snapshots.js';
import {nativeMovementHistory} from '../plate/native-movement-history.js';
import {createSavedSceneRecording} from '../plate/saved-scene-recording.js';
import {createPieceLibrary,createWorkshop} from '../plate/plate-workshop.js';
import {renderingResources} from '../plate/rendering-resources.js';
import {createStaticPanoramaArchive} from '../plate/panorama-archive.js';

globalThis.indexedDB=new IDBFactory();
globalThis.IDBKeyRange=IDBKeyRange;
const image=red=>({width:1,height:1,getContext:()=>({getImageData:()=>({data:new Uint8ClampedArray([red,64,0,255])})})});

test('measured comparison planes, packages and replay sequences survive scoped panorama removal',async()=>{
  const camera={view:'follow',near:1,far:1000,fov:60,aspect:1,projectionX:1,projectionY:1,offsetX:0,offsetY:0,
    eyeX:1,eyeY:2,eyeZ:3,rightX:1,rightY:0,rightZ:0,upX:0,upY:1,upZ:0,forwardX:0,forwardY:0,forwardZ:-1};
  const metadata={capturedAt:'2026-12-12T00:00:00.000Z',tick:23,mapId:'fixture',environmentRevision:'area',
    titleBuild:'fixture',plateBuild:'fixture',renderer:'synthetic',camera,configured:{},effective:{
      sequenceId:'fixture',sequenceTicks:'23',sequenceIndex:0,replaySource:'native',replayMode:'exact',replayRoom:'courtyard',
      replayFormat:'fixture',replayHz:120,sceneSha256:'a'.repeat(64),poseSha256:'b'.repeat(64)}};
  const bytes=()=>renderingResources.inspect().groups.comparisons.bytes;
  const start=bytes(),record=readComparison({fields:image(40),sphere:image(35),metadata});
  assert.equal(bytes()-start,12);
  const blob=await encodeComparison(record);
  assert.equal(bytes()-start,12+blob.size);
  renderingResources.comparison(blob);renderingResources.comparison(record.fields);
  assert.equal(bytes()-start,12+blob.size);
  const copy=await decodeComparison(blob);assert.deepEqual(copy,record);
  assert.equal(bytes()-start,24+blob.size);
  const pairStore=comparisonStore({indexedDB}),sequences=sequenceStore({indexedDB});
  const pair=await pairStore.save('sample',blob),sequence=await decodeSequence([blob]);
  const group=await sequences.save('one tick',sequence.packages);
  const archive=createStaticPanoramaArchive('fixture-renderer');archive.activate('area');
  archive.put('face',{blob:new Blob(['rendered'])});
  let usage;
  for(let i=0;i<40;i++){
    usage=await archive.storage().inspect();
    if(!usage.pending)break;
    await new Promise(resolve=>setImmediate(resolve));
  }
  assert.equal(usage.faces,1);assert.equal(usage.pending,0);
  assert.equal((await archive.storage().remove()).faces,1);
  assert.equal((await archive.storage().inspect()).faces,0);
  assert.deepEqual(await pairStore.open(pair.id),record);
  const reopened=await sequences.open(group.id);
  assert.deepEqual(reopened.ticks,[23]);assert.deepEqual(await reopened.open(0),record);
  assert.deepEqual(copy,record);
});

test('a saved native recording, original scene text and workshop history reopen unchanged after reclamation',async()=>{
  const rows=new Map(),storage={getItem:key=>rows.get(key)??null,setItem:(key,value)=>rows.set(key,value)};
  const library=createPieceLibrary([],null),workshop=createWorkshop({storage,library});
  const box=library.entries.find(entry=>entry.id==='shape/box');
  const id=workshop.place(box,{x:150,y:10,z:270,turn:2});
  workshop.recolor([id],0xff2211);
  workshop.undo();
  const authored=structuredClone(workshop.document),saved=structuredClone(rows);
  assert.equal(workshop.redoDepth,1);
  const catalog=()=>sceneCatalog({factory:indexedDB,storage,validate:parseSceneSnapshot});
  const history=nativeMovementHistory(),body={x:150,y:80,z:40,vx:20,vy:0,vz:7,lookX:0,lookZ:1024};
  history.record(22,body,{forward:true});history.record(23,{...body,z:47},{jump:true});
  const scene={format:'wf-plate-scene-1',app:{room:'world'},sharedPlate:{nativeRecording:history.save()},
    session:{format:'wf-plate-session-1',tick:23,actor:{x:150,y:80,z:47}}};
  const source='\uFEFF'+JSON.stringify(scene,null,2),frame=createSavedSceneRecording(scene).inspect(23);
  assert.equal(frame.mode,'detail');
  const entry=await catalog().save({name:'recorded sample',text:JSON.stringify(scene),
    original:{text:source,filename:'recording.json'}});
  const cache=createStaticPanoramaArchive('rendered');cache.activate('recorded sample');
  cache.put('face',{blob:new Blob(['temporary'])});
  for(let i=0;i<40 && (await cache.storage().inspect()).pending;i++)await new Promise(resolve=>setImmediate(resolve));
  assert.equal((await cache.storage().remove()).faces,1);
  const opened=await catalog().open(entry.id);
  assert.equal(opened.text,source);assert.deepEqual(opened.branch,scene);
  assert.deepEqual(createSavedSceneRecording(opened.branch).inspect(23),frame);
  assert.deepEqual(rows,saved);
  const again=createWorkshop({storage,library});
  assert.deepEqual(again.document,authored);assert.equal(again.redoDepth,1);
  again.redo();assert.notDeepEqual(again.document,authored);
});
