// 032 · The mounted main Donut. Run with node --test tests/tutorial-032-donut-follow.mjs.
// The renderer stops at root submission. No graphics driver, network or device.
import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {surveyedTerrain} from '../plate/recovered-terrain.js';
import {createPlateRenderer} from '../plate/plate-render.js';
import {keepDonutWhole} from '../plate/sky-tiles.js';
import {enterLACabinet} from '../plate/la-cabinet.js';
import {drivingLens} from '../plate/driving-avatars.js';
import {survey} from '../plate/recovered-blocks.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const W=945,H=1864;
function setup(t){
  // Same pre-submission approach as tests/minimap-courtyard.test.mjs, with
  // an available cube target so a disabled backend cannot pass the test.
  const context=new Proxy({measureText:()=>({width:32}),createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    getImageData:()=>({data:new Uint8ClampedArray(4)}),createLinearGradient:()=>({addColorStop(){}})},
    {get:(obj,key)=>obj[key]??(()=>{})});
  const doc={createElement(){return Object.assign(new EventTarget(),{style:{},dataset:{},append(){},remove(){},
    setAttribute(){},replaceChildren(){},getContext:()=>context});}};
  const canvas=Object.assign(doc.createElement(),{ownerDocument:doc,clientWidth:W,clientHeight:H,width:W,height:H,after(){}});
  const gl={MAX_VIEWPORT_DIMS:1,MAX_RENDERBUFFER_SIZE:2,getParameter:k=>k===1?[8192,8192]:8192};
  const engine={...T,TextureLoader:class{load(){return new T.Texture();}},WebGLRenderer:class{
    capabilities={isWebGL2:true,maxTextureSize:2048,maxCubemapSize:2048};
    xr={enabled:false};
    domElement=canvas;
    getContext(){return gl;}
    setDrawingBufferSize(){} dispose(){} setRenderTarget(){} getRenderTarget(){return null;}
    getActiveCubeFace(){return 0;} getActiveMipmapLevel(){return 0;}
    getClearColor(c){return c.set(0);} getClearAlpha(){return 1;} setClearColor(){} clear(){} render(){}
  }};
  for(const [key,value] of Object.entries({THREE:engine,document:doc,window:new EventTarget(),
    localStorage:{getItem:()=>null,setItem(){}},devicePixelRatio:1})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
  }
  return canvas;
}

test('032 · ordinary World Follow keeps the registered tee straight across a dock round trip',async t=>{
  const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
  t.after(()=>game.destroy());
  await game.prepareCourt();
  game.start({mapId:'backup-strats',mode:'play',actorName:'Gravy Guy'});
  const initial=game.getState();
  assert.ok(game.driving.park(initial));
  const state=game.driving.view(initial);
  assert.ok(!state.drivingBodies.camera && !state.map.waitRoom);
  let renderer;
  t.after(()=>renderer?.destroy());
  renderer=createPlateRenderer(setup(t));
  const {fields}=renderer,draw=fields.drawRoots,stop=new Error('before GPU submission');
  const piece=surveyedTerrain().parts.find(p=>p.id==='s9-tee-02-002');
  let basis,roots,original;
  fields.drawRoots=input=>{
    original=input.find(m=>m.name==='Super S9 / tee');
    roots=draw(input);
    throw stop;
  };
  const sample=(options,source)=>{
    let camera;
    assert.throws(()=>renderer.draw(state,{wakeMap:true,reducedMotion:true,...options,
      observeCabinet(_,c){camera=c.clone();camera.updateMatrixWorld();}}),e=>e===stop);
    const {view,zoom}=renderer.viewState();
    assert.deepEqual([view,zoom,camera.fov],['follow',1,58]);
    const current=[...camera.matrixWorldInverse.elements,...camera.projectionMatrix.elements];
    basis??=current;
    assert.deepEqual(current,basis);
    const tile=fields.inspect().tiles;
    assert.ok(original && tile.sources>0);
    assert.equal(tile.active,!source);
    assert.equal(roots.includes(original),source);
    assert.equal(roots.some(o=>o.userData.cachedSky),!source);
    if(!source){assert.ok(tile.farTriangles>0);return;}
    const vertex=(index,corner)=>{
      const p=new T.Vector3().fromBufferAttribute(original.geometry.attributes.position,index).applyMatrix4(original.matrixWorld);
      const [x,y,z]=piece.points[corner];
      assert.deepEqual(p.toArray(),[x,-y,z]);
      return p;
    };
    const a=vertex(277,2),b=vertex(278,6);
    const [[x,y],[u,v],[s,t]]=[9,11,13].map(i=>{
      const p=a.clone().lerp(b,i/16).project(camera);
      return [(1+p.x)*W/2,(1-p.y)*H/2];
    });
    assert.ok(Math.hypot(s-x,t-y)>800);
    assert.ok(Math.abs((s-x)*(v-y)-(t-y)*(u-x))/Math.hypot(s-x,t-y)<1e-8);
  };
  try{
    const ordinary={projection:true,blindOpacity:.74,drawBackdrop(){}};
    sample(ordinary,true);
    sample({projection:true,blindOpacity:.74,drawMap:()=>({visionOpacity:1})},false);
    sample(ordinary,true);
    sample({},true);
  }finally{fields.drawRoots=draw;}
});

test('032 · only detached main Follow extends the existing pullback rule',()=>{
  const select=(view,zoom,options,car=false)=>keepDonutWhole(view,zoom,options,car,true);
  assert.equal(keepDonutWhole('follow',1,{},false,false),false);
  assert.equal(select('follow',1,{}),true);
  assert.equal(select('follow',1,{},true),false);
  for(const view of ['first','free','director','wide','close'])assert.equal(select(view,1,{}),false);
  for(const label of ['scoped','program','compareFrame','opticalEye','newsroomExpanded','projection','drawMap'])
    assert.equal(select('follow',1,{[label]:true}),false,label);
  for(const view of ['follow','wide','close'])assert.equal(select(view,.85,{}),true);
});

test('032 · View Car keeps the LA shelf and basin on their original planes in upper Follow',async t=>{
  const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
  let renderer;
  t.after(()=>{renderer?.destroy();game.destroy();});
  await game.prepareCourt();
  game.start({mapId:'backup-strats',mode:'play',actorName:'Gravy Guy'});
  renderer=createPlateRenderer(setup(t));
  const d=game.driving;
  d.bindCamera(renderer.cameraState);
  assert.ok(d.park(game.getState()));
  const visit=enterLACabinet(game);
  assert.ok(visit && d.selectCamera('follow'));
  const hub=d.view(game.getState()),shown=visit.display(hub);
  const xyz=p=>[p.x,p.y,p.z];
  assert.deepEqual(xyz(shown.actor),[260,430,-60]);
  assert.deepEqual(xyz(shown.drivingBodies.car),[308,430,-60]);
  const upper={projection:true,drawBackdrop(){},blindOpacity:.74};
  const lens=drivingLens(shown,upper);
  assert.equal(lens.view,'follow');
  const {fields}=renderer,draw=fields.drawRoots,stop=new Error('before GPU submission');
  let basis,selected,previous;
  // The measured contact is shelf triangle 2 against basin triangle 1.
  function face(id,n){
    const part=surveyedTerrain().parts.find(p=>p.id===id);
    return survey.faces[n].flatMap(i=>{const [x,y,z]=part.points[i];return [x,-y,z];});
  }
  const targets=[face('s9-shelves-01-001',2),face('s9-basin-03-001',1)];
  fields.drawRoots=input=>{
    selected=draw(input);
    throw stop;
  };
  function sample(options,whole){
    let camera;
    assert.throws(()=>renderer.draw(shown,{...options,wakeMap:true,reducedMotion:true,
      observeCabinet(_,c){camera=c.clone();camera.updateMatrixWorld();}}),e=>e===stop);
    const current=[...camera.matrixWorldInverse.elements,...camera.projectionMatrix.elements];
    basis??=current;
    assert.deepEqual(current,basis);
    const tile=fields.inspect().tiles;
    assert.ok(tile.active && tile.farTriangles>0 && selected.some(m=>m.userData.cachedSky));
    const batches=selected.filter(m=>m.name==='Local stone');
    const planes=targets.map(tri=>batches.some(m=>{
      const a=m.geometry.attributes.position.array;
      for(let i=0;i<a.length;i+=9)if(tri.every((x,j)=>a[i+j]===x))return true;
      return false;
    }));
    t.diagnostic(JSON.stringify({view:lens.view,fov:camera.fov,position:camera.position.toArray(),
      generation:tile.generation,far:tile.farTriangles,planes}));
    assert.deepEqual(planes,[whole,whole]);
    if(previous)assert.equal(tile.generation,previous.generation+1);
    previous=tile;
  }
  try{
    sample(upper,true);
    sample({projection:true,drawMap:()=>({visionOpacity:1}),blindOpacity:.74},false);
    sample(upper,true);
  }finally{fields.drawRoots=draw;}
  const keep=(state,opts=upper,zoom=1)=>keepDonutWhole('follow',zoom,opts,lens,true,state);
  assert.equal(keep(hub),false);
  assert.equal(keep({...shown,drivingBodies:{...shown.drivingBodies,mounted:true}}),false);
  assert.equal(keep({...shown,mode:'demo'}),false);
  assert.equal(keep(shown,upper,5),false);
  assert.equal(keep(shown,{drawMap(){},projection:true},.85),false);
  assert.equal(keepDonutWhole('follow',1,upper,lens,false,shown),false);
  for(const k of ['scoped','program','compareFrame','opticalEye','newsroomExpanded'])
    assert.equal(keep(shown,{...upper,[k]:true}),false,k);
  assert.ok(d.selectCamera(null));
  assert.equal(visit.display(d.view(game.getState())).mapId,hub.mapId);
  assert.deepEqual(xyz(game.getState().actor),xyz(shown.actor));
});
