import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {createCourtyardStream} from '../plate/courtyard-stream.js';
import {TERRAIN_CHUNKS} from '../plate/courtyard-catalog.js';
import {createCourtyardStage} from '../plate/courtyard-stage.js';
import {createPlateRenderer} from '../plate/plate-render.js';
import {createFallbackRenderer} from '../plate/render-fallback.js';
import {worldSpace,WORLD_PLACES} from '../plate/world-landmarks.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {BASIS_SCALE} from '../plate/plate-movement.js';
import {budgetLimits,setBudgetLimits} from '../plate/play-budget.js';
import {createLocalPlates} from '../plate/local-link-plates.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const base={places:WORLD_PLACES,space:worldSpace,signature:'courtyard'};
const tiles=new Map(await Promise.all(Object.entries(TERRAIN_CHUNKS).map(async ([id,chunk])=>
  [id,JSON.parse(await readFile(new URL('..'+chunk.url,import.meta.url)))])));
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const z=6730,west=-5057,east=-5055;

test('an eastward walk reads the next apron before contact even without idle callbacks',async t=>{
  const reads=[],cameraBasis=()=>({rightX:BASIS_SCALE,rightZ:0});
  const reference=createPlateGame(null,{cameraBasis});
  const game=createPlateGame(null,{cameraBasis,readTerrainTile:async id=>{
    reads.push({id,x:game.getState().actor.x});return tiles.get(id);
  }});
  t.after(()=>{game.destroy();reference.destroy();});
  for(const g of [reference,game]){
    g.start({mode:'play'});g.placeActor({x:3109,y:227,z:190},{arrival:true});
  }
  await flush();
  for(const g of [reference,game]){g.step();g.press('right');}
  const first=game.getState().map.space;
  assert.equal(first.installedTerrainOwners.size,6);
  const initial=reads.length;
  for(let i=0;i<80;i++){
    const x=game.getState().actor.x;
    game.step();reference.step();await flush();
    const s=game.getState();
    assert.equal(s.terrainLoading,false,'movement admission must not pause at '+x);
    assert.equal(s.tick,reference.getState().tick);
    assert.deepEqual(s.actor,reference.getState().actor);
    if(x<3136)assert.equal(s.map.space,first,'prefetch changed the active layout');
    else assert.equal(s.map.space.installedTerrainOwners.size,8);
  }
  assert.equal(reads.length-initial,2);
  assert.ok(reads.slice(initial).every(r=>r.x<3136));
  assert.ok(game.getState().actor.x>3150);
});

test('a reversal during an eastward forecast retains support and respects the network budget',async t=>{
  const saved=budgetLimits(),reads=[],deferred=[];
  const game=createPlateGame(null,{cameraBasis:()=>({rightX:BASIS_SCALE,rightZ:0}),readTerrainTile:id=>{
    reads.push(id);
    if(reads.length<=6)return tiles.get(id);
    return new Promise(resolve=>deferred.push(()=>resolve(tiles.get(id))));
  }});
  t.after(()=>{game.destroy();setBudgetLimits(saved);});
  game.start({mode:'play'});game.placeActor({x:3109,y:227,z:190},{arrival:true});await flush();
  game.step();const initial=game.getState().map.space;game.press('right');
  assert.ok(setBudgetLimits({...saved,bytesPerSecond:1}));
  game.step(20);await flush();
  assert.equal(reads.length,6);
  assert.ok(setBudgetLimits({...saved,bytesPerSecond:Math.max(TERRAIN_CHUNKS['1,0'].bytes,TERRAIN_CHUNKS['1,1'].bytes)}));
  game.step(2);await flush();
  assert.equal(deferred.length,1);
  game.press('right',false);game.press('left');
  for(let i=0;i<80;i++){
    game.step();
    if(i===30){deferred[0]();await flush();}
    const state=game.getState();
    assert.equal(state.terrainLoading,false);assert.equal(state.map.space,initial);
    assert.ok(state.actor.grounded && !state.actor.inVoid);
  }
  assert.ok(game.getState().actor.x<3109);
  assert.equal(reads.length,7);
});

test('the leading edge fills missing owners alongside an idle read without early installation',async()=>{
  const requests=[],pending=new Map(),installs=[];
  const stream=createCourtyardStream(()=>installs.push(stream.layout(base)),id=>{
    requests.push(id);
    if(!installs.length)return tiles.get(id);
    return new Promise(resolve=>pending.set(id,()=>resolve(tiles.get(id))));
  });
  stream.around(3109,190,960);await flush();
  assert.ok(stream.around(3109,190,960));
  const initial=installs[0].space;
  assert.equal(initial.installedTerrainOwners.size,6);
  stream.warm({x:3140,z:190});await flush();
  assert.equal(pending.size,1);
  stream.approach(3109,190,16,0);await flush();
  assert.equal(pending.size,1,'forecast must cross a cell edge');
  stream.approach(3109,190,31,0);await flush();
  assert.equal(pending.size,2);
  const [first,last]=pending.values();
  last();await flush();
  assert.ok(stream.around(3109,190,960));
  assert.equal(stream.around(3140,190,960),false);
  assert.ok(stream.around(3109,190,960));
  assert.equal(installs.length,1);
  first();await flush();
  assert.ok(stream.around(3140,190,960));
  assert.equal(installs.at(-1).space.installedTerrainOwners.size,8);
  assert.ok(stream.around(3109,190,960));
  assert.deepEqual(installs.at(-1).space.terrainPreview,initial.terrainPreview);
  assert.equal(requests.length,8,'no duplicate request after a quick reversal');
  assert.equal(stream.loading,false);
});

test('crossing a half-cell after a completed approach keeps the east runway ready',async()=>{
  const requests=[],installs=[];
  const stream=createCourtyardStream(()=>installs.push(stream.layout(base).space),id=>{
    requests.push(id);return tiles.get(id);
  });
  stream.around(1070,190,960);await flush();
  assert.ok(stream.around(1070,190,960));
  const initial=installs[0];
  assert.ok(stream.around(3109,190,960));
  stream.approach(3109,190,39,0);
  await flush();
  assert.deepEqual(requests.slice(6),['1,0','1,1']);
  // The half-cell prefetch allowance resets just before x = 3136.
  assert.ok(stream.around(3120,190,960));
  assert.equal(installs.length,1);
  assert.equal(initial.installedTerrainOwners.size,6);
  assert.equal(stream.around(3137,190,960),true);
  assert.equal(stream.loading,false);
  assert.equal(installs[1].installedTerrainOwners.size,8);
  assert.ok(stream.around(3109,190,960));
  assert.deepEqual(installs[2].terrainPreview,initial.terrainPreview);
  await flush();
  assert.equal(requests.length,8);
});

test('successful forecasts survive allowance resets without increasing the four-tile limit',async()=>{
  const requests=[],installs=[];
  const stream=createCourtyardStream(()=>installs.push(stream.layout(base).space),id=>{
    requests.push(id);return tiles.get(id);
  });
  stream.around(3109,190,960);await flush();
  assert.ok(stream.around(3109,190,960));
  const initial=requests.length;
  const forecast=async()=>{
    for(const [x,z] of [[3140,190],[3140,190],[-5055,6730],[-5055,6730],[-5055,6730],[10000,-8100]]){
      stream.warm({x,z});await flush();
    }
  };
  await forecast();
  assert.equal(requests.length-initial,4);
  assert.equal(installs.length,1);
  assert.ok(stream.around(1010,190,960));
  assert.equal(installs.length,1);
  await forecast();
  assert.ok(requests.length>initial+4 && requests.length<=initial+8);
  assert.equal(new Set(requests).size,requests.length);
  assert.equal(stream.around(3140,190,960),true);
  assert.equal(stream.loading,false);
  assert.equal(installs[1].installedTerrainOwners.size,8);
});

test('a reversal retains installed support until the latest wanted set can commit',async()=>{
  const deferred=new Map(),installs=[];
  const stream=createCourtyardStream(()=>installs.push(stream.layout(base)),id=>new Promise(resolve=>deferred.set(id,resolve)));
  function finish(){for(const [id,resolve] of deferred)resolve(tiles.get(id));deferred.clear();}
  stream.around(west,z,960);await flush();finish();await flush();
  assert.ok(stream.around(west,z,960));const first=installs[0];
  assert.equal(first.space.installedTerrainOwners.size,5);
  assert.equal(stream.around(east,z,960),false);await flush();
  assert.ok(deferred.size);
  assert.ok(stream.around(west,z,960));finish();await flush();
  assert.ok(stream.around(west,z,960));assert.equal(installs.length,1);
  assert.equal(first.space.installedTerrainOwners,stream.layout(base).space.installedTerrainOwners);
  assert.equal(stream.around(east,z,960),true,'a read completed after reversal is immediately reusable');
  await flush();
  assert.equal(deferred.size,0);
  assert.equal(installs.length,2);
  assert.equal(installs[1].space.installedTerrainOwners.size,8);
  assert.ok(stream.around(west,z,960));assert.equal(installs.length,3);
  assert.deepEqual(installs[2].space.terrainPreview,first.space.terrainPreview);
  assert.deepEqual([...installs[2].space.residentSupport.keys()],[...first.space.residentSupport.keys()]);
  for(let visit=0;visit<30;visit++){
    assert.equal(stream.around(east,z,960),true);
    assert.equal(installs.at(-1).space.installedTerrainOwners.size,8);
    assert.equal(stream.around(west,z,960),true);
    assert.equal(installs.at(-1).space.installedTerrainOwners.size,5);
  }
  await flush();
  assert.equal(deferred.size,0);
  assert.equal(stream.loading,false);
});

test('returning after a cancelled crossing waits only for the single failed read',async t=>{
  let now=100;
  t.mock.method(Date,'now',()=>now);
  const waiting=new Map(),changes=[],reads=[];
  const stream=createCourtyardStream(()=>changes.push(stream.layout(base)),id=>{
    reads.push(id);
    if(!changes.length)return tiles.get(id);
    return new Promise((resolve,reject)=>waiting.set(id,{resolve,reject}));
  });
  stream.around(west,z,960);await flush();
  assert.ok(stream.around(west,z,960));
  const original=changes[0].space;
  assert.equal(stream.around(east,z,960),false);await flush();
  assert.equal(waiting.size,3);
  assert.ok(stream.around(west,z,960));
  const [missing]=waiting.keys();
  for(const [id,{resolve,reject}] of waiting)id===missing?reject(Error('interrupted')):resolve(tiles.get(id));
  waiting.clear();await flush();
  assert.equal(stream.around(east,z,960),false);await flush();
  assert.equal(waiting.size,0,'successful reads survived reversal and the failed read is cooling down');
  assert.equal(changes.length,1);
  assert.equal(stream.layout(base).space.installedTerrainOwners,original.installedTerrainOwners);
  now+=1500;
  assert.equal(stream.around(east,z,960),false);await flush();
  assert.deepEqual([...waiting.keys()],[missing]);
  assert.equal(reads.length,9);
  waiting.get(missing).resolve(tiles.get(missing));await flush();
  assert.ok(stream.around(east,z,960));
  assert.equal(changes.length,2);
  assert.equal(changes[1].space.installedTerrainOwners.size,8);
  assert.ok(stream.around(west,z,960));
  assert.equal(stream.loading,false);
  assert.deepEqual(changes.at(-1).space.terrainPreview,original.terrainPreview);
});

test('an entering neighbor recuts only the overlapping slab of a retained tile',()=>{
  const rows=[...tiles.values()].flat().sort(([a],[b])=>a-b).map(([,p])=>p);
  const retainedId='viaduct-bypass-ridge',clippedId='creator-hollow-walk',neighborId='creator-edge-promenade';
  const before={plates:rows.filter(p=>[retainedId,clippedId].includes(p.id)),terrainPreview:[]};
  const after={...before,plates:rows.filter(p=>[retainedId,clippedId,neighborId].includes(p.id))};
  const stage=new T.Group(),terrain=createCourtyardStage(T,stage,before,{addTerrain(){},removeTerrain(){}},{removeTerrain(){},updateTerrain(){}});
  const roots=id=>stage.children.filter(o=>o.userData.plateId===id);
  terrain.sync(terrain.plan(before),before);
  const steady=roots(retainedId),original=roots(clippedId);
  assert.ok(steady.length && original.length);
  terrain.sync(terrain.plan(after),after);
  assert.deepEqual(roots(retainedId),steady);
  assert.ok(roots(clippedId).length && roots(clippedId).every(o=>!original.includes(o)));
  const second=roots(clippedId),neighbor=roots(neighborId);
  assert.ok(neighbor.length);
  for(let pass=0;pass<10;pass++){
    terrain.sync(terrain.plan(before),before);
    assert.equal(roots(neighborId).length,0);
    original.forEach((o,i)=>assert.equal(roots(clippedId)[i],o));
    terrain.sync(terrain.plan(after),after);
    second.forEach((o,i)=>assert.equal(roots(clippedId)[i],o));
    neighbor.forEach((o,i)=>assert.equal(roots(neighborId)[i],o));
  }
  const released=new Set();
  for(const o of [...original,...second,...neighbor])o.geometry.addEventListener('dispose',()=>released.add(o));
  terrain.clear();assert.equal(stage.children.length,0);
  assert.equal(released.size,original.length+second.length+neighbor.length);
});

for(const [name,create] of [['WebGL',createPlateRenderer],['Canvas',createFallbackRenderer]]){
  test(name+' retains cabinet, terrain and geometry identities across the Hollow Soul road boundary',async t=>{
    const groups=[];
    const context=new Proxy({measureText:()=>({width:32}),createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
      getImageData:()=>({data:new Uint8ClampedArray(4)}),createLinearGradient:()=>({addColorStop(){}})},
      {get:(target,key)=>target[key]??(()=>{})});
    const doc={createElement(){return Object.assign(new EventTarget(),{style:{},dataset:{},append(){},remove(){},setAttribute(){},replaceChildren(){},getContext:()=>context});}};
    const canvas=Object.assign(doc.createElement(),{ownerDocument:doc,clientWidth:960,clientHeight:540,after(){}});
    const gl={MAX_VIEWPORT_DIMS:1,MAX_RENDERBUFFER_SIZE:2,getParameter:key=>key===1?[8192,8192]:8192};
    const engine={...T,Group:class extends T.Group {constructor(){super();groups.push(this);}},
      TextureLoader:class{load(){return new T.Texture();}},WebGLRenderer:class{capabilities={isWebGL2:true};getContext(){return gl;}}};
    const game=createPlateGame(null),baseline=game.getState();
    for(const [key,value] of Object.entries({THREE:engine,document:doc,window:new EventTarget(),localStorage:{getItem:()=>null,setItem(){}}})){
      const old=Object.getOwnPropertyDescriptor(globalThis,key);Object.defineProperty(globalThis,key,{value,configurable:true});
      t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
    }
    const renderer=create(canvas),stream=createCourtyardStream(()=>{},async id=>tiles.get(id)),stop=new Error('camera reached');
    const saved=new Map(),times=[],churn=[];
    const disposed=new Set();
    let stage,currentLayout,lastKey,previous=new Set(),previousDisposals=0;
    async function frame(x,baseRevision=0){
      if(!stream.around(x,z,960)){await flush();assert.ok(stream.around(x,z,960));}
      const layout=stream.layout(base,baseRevision),key=layout.signature+'/'+baseRevision;
      if(lastKey!==key){currentLayout=layout;lastKey=key;}
      const map={...baseline.map,worldLayout:currentLayout,space:{...baseline.map.space,...currentLayout.space}};
      const state={...baseline,map,mapId:map.id,actor:{...baseline.actor,x,z}};
      const time=performance.now();
      assert.throws(()=>renderer.draw(state,{wakeMap:true,observeCabinet(){throw stop;}}),error=>error===stop);
      times.push(Math.round((performance.now()-time)*10)/10);
      stage=groups.findLast(g=>g.parent?.isScene && g.children.some(c=>c.userData.cabinetId));
      assert.ok(stage);
      const parts=new Set(stage.children);
      churn.push({roots:parts.size,removed:[...previous].filter(o=>!parts.has(o)).length,disposed:disposed.size-previousDisposals});
      previous=parts;previousDisposals=disposed.size;
      for(const o of parts)if(!saved.has(o)){
        saved.set(o,o.geometry);
        o.geometry?.addEventListener('dispose',()=>disposed.add(o.geometry));
      }
      return {parts,owners:new Set(layout.space.installedTerrainOwners)};
    }
    const first=await frame(west);
    const cabinet=[...first.parts].find(o=>o.userData.cabinetId),road=[...first.parts].find(o=>o.userData.plateId==='hollow-R3-W3-x-0');
    assert.ok(cabinet && road);
    const stable=await frame(west+0.2),crossed=await frame(east),back=await frame(west);
    assert.deepEqual([first.owners.size,crossed.owners.size,back.owners.size],[5,8,5]);
    assert.equal(stable.parts.size,first.parts.size);
    for(const frame of [stable,crossed,back]){
      assert.ok(frame.parts.has(cabinet));
      assert.ok(frame.parts.has(road));
      assert.equal(saved.get(road),road.geometry);assert.ok(!disposed.has(road.geometry));
    }
    const entered=[...crossed.parts].filter(o=>o.userData.plateId && !first.parts.has(o));
    assert.ok(entered.length>0 && entered.some(o=>!back.parts.has(o)));
    assert.ok([...first.parts].some(o=>o.userData.terrainPreview && !crossed.parts.has(o)));
    assert.ok([...back.parts].some(o=>o.userData.terrainPreview));
    await frame(west,1);
    assert.ok(!stage.children.includes(cabinet),'an authored layout revision still rebuilds the stage');

    const live=createPlateGame(null,{readTerrainTile:async id=>tiles.get(id)});
    await live.prepareCourt();
    const cities=createLocalPlates(),destination=cities.places.find(p=>p.exampleId);
    function redraw(){
      const state=live.getState();
      assert.throws(()=>renderer.draw(state,{wakeMap:true,observeCabinet(){throw stop;}}),error=>error===stop);
      return groups.findLast(g=>g.parent?.isScene && g.children.some(c=>c.userData.cabinetId));
    }
    const resident=redraw();
    const machine=resident.children.find(o=>o.userData.cabinetId);
    const footing=resident.children.find(o=>o.userData.plateId===destination.id && o.userData.surveySurface);
    assert.ok(footing && machine);
    for(let arrivalTick=1;arrivalTick<=6;arrivalTick++){
      assert.equal(cities.recordNewsArrival({readerId:'reader-'+arrivalTick,readTick:0,arrivalTick,
        compilationId:destination.exampleId,plateId:destination.id}),true);
      live.setWorldLayout(cities.layout,false,null,false,false,true);
      const slab=live.getState().map.space.plates.find(p=>p.id===destination.id);
      const current=redraw();
      assert.ok(current.children.includes(machine),'an arrival must retain cabinet programs');
      assert.ok(current.children.includes(footing),'a growing city should reuse the mounted foundation');
      assert.deepEqual([footing.scale.x,footing.scale.z],[slab.maxX-slab.minX,slab.maxZ-slab.minZ]);
      assert.deepEqual([footing.position.x,footing.position.z],[(slab.minX+slab.maxX)/2,(slab.minZ+slab.maxZ)/2]);
    }
    cities.vote('halo',7);live.setWorldLayout(cities.layout);
    assert.ok(!redraw().children.includes(machine),'a separate authored edit must invalidate the stage');
    t.diagnostic('structural fixture CPU milliseconds through camera positioning '+JSON.stringify(times)+'; stage roots, removals and watched geometry disposals '+JSON.stringify(churn));
  });
}
