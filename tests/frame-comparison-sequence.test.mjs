import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {IDBFactory} from 'fake-indexeddb';
import {planSequence,captureSequence,decodeSequence,sequenceStore} from '../plate/frame-comparison-sequence.js';
import {openComparisonSequences} from '../plate/frame-comparison-sequence-commands.js';
import {createSavedScenePresentation} from '../plate/saved-scene-presentation.js';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {comparisonStore,encodeComparison} from '../plate/frame-comparison-record.js';
import {measureRegion} from '../plate/frame-comparison-region.js';
import {WORLD_ACTIVITY_MAPS} from '../plate/activities-world.js?v=local-world-20261202-2';
import {createCityTectonics} from '../plate/city-tectonics.js';
import {nativeMovementHistory} from '../plate/native-movement-history.js';
import {PLATE_SCALE as scale} from '../plate/plate-movement.js';
import {openDevelopmentCommands} from '../plate/development-commands.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
function replay(room='rat'){
  const scene=JSON.parse(readFileSync(new URL('./fixtures/classic-claim-scene.json',import.meta.url)));
  scene.app.room=room;
  return scene;
}
function globals(t,values){
  for(const [name,value] of Object.entries(values)){
    const old=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{value,configurable:true});
    t.after(()=>old?Object.defineProperty(globalThis,name,old):delete globalThis[name]);
  }
}

// One scratch surface is overwritten for each pass, then cleared before draw returns.
function fixture(t){
  const browser=Object.assign(new EventTarget(),{indexedDB:new IDBFactory(),devicePixelRatio:1});
  const doc=browser.document={defaultView:browser,body:{dataset:{titleBuild:'title'}},
    getElementById:()=>({dataset:{titleBuild:'plate',screenId:'screen'}}),
    createElement(tag){
      const node=Object.assign(new EventTarget(),{tag,ownerDocument:doc,style:{},children:[],
        clientWidth:2,clientHeight:1,width:2,height:1,setAttribute(){},remove(){},select(){},replaceWith(){},
        append(...items){this.children.push(...items);this.childElementCount=this.children.length;}});
      if(tag==='canvas'){
        const context={drawImage(source){node.bytes=source.bytes.slice();},
          getImageData:()=>({data:node.bytes.slice()}),createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
          putImageData(image){node.bytes=image.data.slice();}};
        node.getContext=(kind,options)=>{assert.equal(kind,'2d');if(options)node.alpha=options.alpha;return context;};
      }
      return node;
    }};
  globals(t,{THREE:T,window:browser,document:doc});
  const log={ticks:[],destroyed:0,outer:true,parks:0,releases:0};
  const targets={makeCanvas(canvas,options){
    assert.equal(options.canControl(),false);assert.equal(options.transientView,'follow');
    const basis={eye:{x:0,y:8,z:10},right:{x:1,y:0,z:0},up:{x:0,y:1,z:0},forward:{x:0,y:0,z:-1},
      projection:{x:1,y:2,offsetX:0,offsetY:0},fov:52,aspect:2,near:.1,far:9000};
    return {
      viewState:()=>({view:'follow',zoom:1}),opticalBasis:()=>basis,
      fields:{inspect:()=>({configured:{center:10,outer:30},outerComparison:log.outer,
        centerDistance:10,middleDistance:30}),setOuterComparison:value=>{log.outer=value;}},
      destroy(){log.destroyed++;},
      draw(state,options){
        assert.equal(state.mode,'replay');assert.equal(options.opticalEye,undefined);
        assert.equal(options.avatarHud,false);assert.equal(options.drawMap,null);
        assert.equal(log.outer,false);
        log.ticks.push(state.tick);basis.eye.x=state.actor.x;
        canvas.bytes=Uint8ClampedArray.of(state.tick,10,80,255,15,20,25,255);
        options.compareFrame('fields',canvas);
        canvas.bytes.set([state.tick+1,12,77,255]);
        log.between?.(state,basis,canvas,options);
        options.compareFrame('sphere',canvas);
        canvas.bytes.fill(0);
      }
    };
  }};
  function presentation(plan){
    return createSavedScenePresentation(plan.scene,doc.createElement('canvas'),null,targets);
  }
  async function capture(plan,current=()=>true){
    const view=presentation(plan);
    try{return await captureSequence(plan,view,()=>({environmentRevision:'test-assets',renderer:'fixture'}),current);}
    finally{view.destroy();}
  }
  return {browser,doc,targets,log,capture,presentation};
}

test('only exact checkpoints, samples or retained-input poses enter the requested order',()=>{
  const scene=replay();
  const plan=planSequence(scene,'130, 121 136');
  assert.deepEqual(plan.frames.map(f=>[f.tick,f.mode]),[[130,'exact'],[121,'exact'],[136,'checkpoint']]);
  assert.equal(plan.sha256,hash(JSON.stringify(scene)));
  scene.session.tick=999;assert.equal(plan.scene.session.tick,136);
  for(const invalid of ['','-1','2.5','121,,130','136 136','137','16','121 16 130'])
    assert.throws(()=>planSequence(plan.scene,invalid));
  const history=nativeMovementHistory();
  const body={x:56*scale,y:420*scale,z:0,vx:1,vy:2,vz:3,lookX:-1024,lookZ:0};
  history.record(100,body,{jump:true});history.retention(0);history.retention(5);
  history.record(103,{...body,x:body.x+120},{left:true});
  const native={format:'wf-plate-scene-1',app:{room:'house'},session:{tick:105},sharedPlate:{nativeRecording:history.save()}};
  assert.deepEqual(planSequence(native,'103 100').frames.map(f=>f.mode),['detail','checkpoint']);
  assert.throws(()=>planSequence(native,'101'),/no exact/);
});

test('private sequence reopens immutable opaque pairs in source order with per-tick camera and region identities',async t=>{
  const {browser,capture,log}=fixture(t),scene=replay(),before=JSON.stringify(scene);
  const plan=planSequence(scene,'130 121 136'),sequence=await capture(plan);
  assert.equal(JSON.stringify(scene),before);assert.equal(log.outer,true);assert.equal(log.destroyed,1);
  assert.deepEqual(log.ticks,[130,121,136]);
  const id=(await sequenceStore(browser).save('Isolated view',sequence.packages)).id;
  assert.deepEqual(await comparisonStore(browser).list(),[]);
  const store=sequenceStore(browser),saved=await store.open(id);
  assert.deepEqual(saved.ticks,[130,121,136]);assert.equal(saved.sha256,hash(before));
  for(const [index,tick] of saved.ticks.entries()){
    const pair=await saved.open(index);
    assert.equal(pair.metadata.tick,tick);
    assert.equal(pair.metadata.camera.eyeX,plan.frames[index].actor.x);
    assert.equal(pair.metadata.mapId,'world-rat');assert.equal(pair.metadata.environmentRevision,'test-assets');
    assert.deepEqual([...pair.fields],[tick,10,80,255,15,20,25,255]);
    assert.deepEqual([...pair.sphere],[tick+1,12,77,255,15,20,25,255]);
    assert.deepEqual([...pair.difference],[1,2,3,255,0,0,0,255]);
    const report=await measureRegion(pair,{x:0,y:0,width:1,height:1,threshold:2});
    assert.equal(report.above,1);assert.equal(report.source.sha256.fields,hash(pair.fields));
    assert.equal(report.source.metadata.effective.sceneSha256,hash(before));
    pair.fields.fill(255);assert.equal((await saved.open(index)).fields[0],tick);
  }
  await store.remove(id);assert.deepEqual(await store.list(),[]);assert.equal(log.ticks.length,3);
});

test('changed scene, shifted camera, duplicate pass, different size, non-opaque pixels and cancellation fail closed',async t=>{
  const {capture,log}=fixture(t),plan=planSequence(replay(),'121 130');
  for(const [between,pattern] of [
    [(s,b)=>b.eye.y++,/camera changed/],
    [s=>s.actor.x++,/scene changed/],
    [s=>s.tick++,/scene changed/],
    [(_,b)=>b.far=NaN,/basis is incomplete/],
    [(_,b,c,o)=>o.compareFrame('fields',c),/one Fields pass/],
    [(_,b,c)=>c.width++,/different dimensions/],
    [(_,b,c)=>c.bytes[3]=1,/Opaque frame/],
    [()=>{throw Error('No frame');},/No frame/]
  ]){
    log.between=between;
    await assert.rejects(capture(plan),pattern);
    assert.equal(log.outer,true);
  }
  let current=true;log.between=()=>{current=false;};
  await assert.rejects(capture(plan,()=>current),/closed/);
  assert.equal(log.destroyed,9);assert.equal(log.ticks.length,9);
});

test('missing, reordered, mixed, or corrupted members cannot be reopened or committed',async t=>{
  const {browser,capture}=fixture(t),plan=planSequence(replay(),'121 130');
  const {packages:a}=await capture(plan),{packages:b}=await capture(plan);
  const bytes=new Uint8Array(await a[1].arrayBuffer());bytes[bytes.length-4]^=1;
  for(const invalid of [[],a.slice(1),a.slice(0,1),[a[1],a[0]],[a[0],b[1]],[a[0],new Blob([bytes])]]){
    await assert.rejects(decodeSequence(invalid));
    await assert.rejects(sequenceStore(browser).save('No partial',invalid));
  }
  assert.deepEqual(await sequenceStore(browser).list(),[]);
});

function keyboard(t){
  const f=fixture(t);
  let page,field,submit,errors=[];
  const deck={
    get pageId(){return field?null:page?.id;},get editingField(){return field;},
    openPage(next){page?.onClose();page=next;field=null;},
    openField(next,back,accept){field=next;submit=accept;},
    openApps(){page?.onClose();page=field=null;}
  };
  const board=createFeatureKeyboard({ownerDocument:f.doc,append(){}},()=>deck,error=>errors.push(error));
  const scene=replay();
  const ctx=()=>({...board.begin('Saved work'),world:{canCapture:()=>false,capture:assert.fail,restore:assert.fail},
    pinsAvailable:()=>false,parkSavedScenePlayback(){f.log.parks++;return ()=>{f.log.releases++;};}});
  return {...f,scene,ctx,deck,errors,get page(){return page;},
    open:()=>openComparisonSequences(ctx(),scene,deck.openApps,f),
    press:id=>page.items.find(item=>item.id===id).run(),
    submit:value=>{field.value=value;return submit();}};
}

test('Saved work reopens a sequence without a recording or draw and shares pixel and regional commands',async t=>{
  const f=keyboard(t),before=JSON.stringify(f.scene);
  f.open();f.press('capture');await f.submit('130 121');
  assert.equal(f.page.id,'comparison-sequences');assert.match(f.page.description,/Ticks 130, 121/);
  assert.equal(f.log.parks,1);assert.equal(f.log.releases,1);assert.equal(f.log.destroyed,1);
  f.press('save');await f.submit('My sequence');
  assert.match(f.page.description,/My sequence/);
  f.deck.openApps();
  openDevelopmentCommands(f.ctx());
  await f.press('comparison-sequences');assert.equal(f.page.id,'comparison-sequences');
  assert.ok(!f.page.items.some(item=>item.id==='capture'));
  await f.press('saved');await f.press('sequence-1');
  await f.press('pair-1');assert.equal(f.page.id,'frame-comparison');
  assert.match(f.page.description,/Tick 121/);assert.ok(!f.page.items.some(item=>item.id==='capture'));
  f.press('pixel');await f.submit('0 0');assert.match(f.page.description,/121, 10, 80/);
  f.press('region');await f.submit('0 0 1 1 2');
  assert.equal(f.page.id,'frame-comparison-region');
  assert.match(f.page.content.textContent,/1 \/ 1 pixels changed/);
  f.page.back();f.press('settings');assert.match(f.page.content.textContent,/replay mode · exact/);
  assert.match(f.page.content.textContent,/No historical camera/);
  f.page.back();f.press('exit');
  await f.press('pair-0');assert.match(f.page.description,/Tick 130/);f.page.back();
  f.press('remove');await f.press('confirm');
  assert.deepEqual(await sequenceStore(f.browser).list(),[]);
  assert.deepEqual(f.log.ticks,[130,121]);assert.equal(f.log.parks,1);
  assert.deepEqual(f.errors,[]);assert.equal(JSON.stringify(f.scene),before);
});

test('leaving mid-capture releases the parked session once and cannot replace a reopened keyboard page',async t=>{
  const f=keyboard(t);
  f.open();f.press('capture');
  const pending=f.submit('121,136');
  assert.equal(f.page.id,'comparison-sequence-capture');
  f.press('cancel');f.deck.openApps();f.open();
  const next=f.page;
  await pending;
  assert.equal(f.page,next);assert.equal(f.log.destroyed,1);
  assert.equal(f.log.parks,1);assert.equal(f.log.releases,1);assert.deepEqual(f.log.ticks,[121]);
  assert.deepEqual(await sequenceStore(f.browser).list(),[]);
  f.log.between=()=>{throw Error('Readback unavailable');};
  f.press('capture');await f.submit('130');
  assert.match(f.page.description,/Readback unavailable/);assert.equal(f.log.releases,2);
  assert.equal(f.log.destroyed,2);assert.equal(f.log.outer,true);
});

test('courtyard replay waits for private terrain and refuses missing geometry',async t=>{
  const {capture,targets,log}=fixture(t),scene=replay('world');
  const plan=planSequence(scene,'130');
  let checks=0;
  targets.makeStream=()=>({layout:layout=>layout,loading:true,around:()=>++checks>1});
  const sequence=await capture(plan),pair=await sequence.open(0);
  assert.equal(checks,2);assert.equal(pair.metadata.mapId,'backup-strats');
  targets.makeStream=()=>({layout:layout=>layout,loading:false,around:()=>false});
  await assert.rejects(capture(plan),/terrain is unavailable/);
  const tectonics=createCityTectonics();
  tectonics.sync([{id:'city',plateId:'test-city',x:0,z:0,halfWidth:16,halfDepth:16,
    genreId:null,genreAnchor:null,usage:null,subscribers:null,
    attachments:{side:1,boxes:[{minX:0,maxX:80,minZ:0,maxZ:1}]}}],0);
  scene.app.cityTectonics=tectonics.snapshot();
  await assert.rejects(capture(planSequence(scene,'121')),/workshop geometry is unavailable/);
  assert.deepEqual(log.ticks,[130]);
});

test('the real software renderer takes both passes through an isolated follow view on a CPU test surface',async t=>{
  const {capture,targets,doc}=fixture(t);
  delete targets.makeCanvas;
  globals(t,{Path2D:class {moveTo(){}lineTo(){}closePath(){}rect(){}},devicePixelRatio:1});
  const create=doc.createElement,surfaces=[];
  doc.createElement=tag=>{
    const canvas=create(tag);
    if(tag!=='canvas')return canvas;
    surfaces.push(canvas);
    Object.assign(canvas,{width:96,height:54,clientWidth:96,clientHeight:54,dataset:{},after(){}});
    const ctx={canvas,createLinearGradient:()=>({addColorStop(){}}),createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
      getImageData(x,y,w,h){
        const image=this.createImageData(w,h);
        image.data.fill(255);return image;
      },putImageData(){},drawImage(){},clearRect(){},resetTransform(){},setTransform(){},transform(){},
      save(){},restore(){},beginPath(){},closePath(){},fill(){},fillRect(){},clip(){},rect(){},moveTo(){},lineTo(){},
      stroke(){},arc(){},fillText(){},measureText:()=>({width:8}),translate(){},rotate(){},scale(){}};
    canvas.getContext=kind=>{assert.equal(kind,'2d');return ctx;};
    return canvas;
  };
  const sequence=await capture(planSequence(replay(),'121 130'));
  const first=await sequence.open(0),last=await sequence.open(1);
  assert.equal(first.metadata.camera.view,'follow');
  assert.ok(first.metadata.effective.sphereFaceSize>0);
  assert.equal(first.metadata.tick,121);assert.equal(last.metadata.tick,130);
  assert.deepEqual([first.width,first.height],[96,54]);
  assert.ok(surfaces.some(canvas=>canvas.width===1 && canvas.height===1));
});

test('the comparison target cannot retain a reference to a shared activity room or substitute a different replay pose',async t=>{
  const {capture,log,presentation}=fixture(t),plan=planSequence(replay(),'130');
  let map;
  log.between=state=>{map=state.map;};
  await capture(plan);
  assert.ok(!WORLD_ACTIVITY_MAPS.includes(map),'a paired draw needs private activity geometry');
  assert.deepEqual(map,WORLD_ACTIVITY_MAPS.find(row=>row.id===map.id));
  const adapter=presentation(plan);
  try{
    const proxy={compareFrame:(frame,submit,current)=>adapter.compareFrame(
      {...frame,actor:{...frame.actor,x:frame.actor.x+1}},submit,current)};
    await assert.rejects(captureSequence(plan,proxy,()=>({environmentRevision:'fixture'}),()=>true),/selected pose/);
  }finally{adapter.destroy();}
});

test('matching pair checksums cannot substitute for a complete replay source and clock',async t=>{
  const {capture}=fixture(t),plan=planSequence(replay(),'121 130');
  const sequence=await capture(plan);
  for(const [field,value] of [
    ['replayFormat',undefined],['replayFormat',' '],['replayHz',undefined],['replayHz',0],
    ['replayHz',-120],['replayHz','120'],['sequenceId',true],['replayRoom',42]
  ]){
    const blobs=[];
    for(const index of [0,1]){
      const frame=await sequence.open(index);
      if(value===undefined)delete frame.metadata.effective[field];
      else frame.metadata.effective[field]=value;
      blobs.push(await encodeComparison(frame));
    }
    await assert.rejects(decodeSequence(blobs),/replay comparison source/,field+' '+String(value));
  }
  assert.deepEqual((await decodeSequence(sequence.packages)).ticks,[121,130]);
});
