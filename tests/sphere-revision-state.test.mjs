import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createRequire} from 'node:module';
import {createPlateRenderer} from '../plate/plate-render.js';
import {createVehicleFleet} from '../plate/comma-vehicles.js';
import {createSphereSourceRevision} from '../plate/sphere-source-revision.js';
const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

function fixture(){
  const scene=new T.Scene(),plane=new T.Plane(new T.Vector3(0,1,0),4);
  const volume={origin:new T.Vector3(),environment:{planes:[plane],floorShadows:[[plane.clone()]]},starShadows:[[plane.clone()]]};
  const read=createSphereSourceRevision(T);
  return {scene,volume,read:(tick=7)=>read(scene,tick,volume)};
}

test('the first clean scene after a dynamic draw cannot reuse its untracked pixels',()=>{
  const {scene,read}=fixture(),mesh=new T.Mesh();
  scene.add(mesh);
  const normal=mesh.onBeforeRender;
  mesh.onBeforeRender=()=>{};
  const initial=read(),dynamic=read();
  assert.notEqual(initial,dynamic);
  mesh.onBeforeRender=normal;
  const restored=read();
  assert.notEqual(restored,dynamic);
  assert.equal(read(),restored);
});

test('same-version instance and interleaved buffers are distinct drawing sources',()=>{
  const {scene,read}=fixture(),mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),2);
  const attr=new T.InterleavedBufferAttribute(new T.InterleavedBuffer(new Float32Array(96),4),3,0);
  mesh.geometry.setAttribute('position',attr);
  scene.add(mesh);
  const a=read();
  mesh.instanceMatrix=mesh.instanceMatrix.clone();
  const b=read();assert.notEqual(b,a);
  attr.data=new T.InterleavedBuffer(new Float32Array(96),4);
  const c=read();assert.notEqual(c,b);
  attr.needsUpdate=true;
  const d=read();assert.notEqual(d,c);
  mesh.setColorAt(0,new T.Color(0x123456));
  const e=read();assert.notEqual(e,d);assert.equal(read(),e);
  mesh.instanceColor=mesh.instanceColor.clone();
  assert.notEqual(read(),e);
});

test('shared geometry and paint stay live while unchanged stationary scans retain a revision',()=>{
  const {scene,volume,read}=fixture(),geo=new T.BoxGeometry(),map=new T.Texture();
  const paint=new T.MeshStandardMaterial({map}),other=new T.MeshBasicMaterial();
  const uniforms={vectors:{value:[new T.Vector4(1,2,3,4),new T.Matrix3(),new T.Quaternion()]},
    offsets:{value:new Float32Array([3,7])}};
  const shader=new T.ShaderMaterial({uniforms});
  const far=new T.Mesh(geo,[paint,other]),near=new T.Mesh(geo,paint),light=new T.HemisphereLight();
  const group=new T.Group();
  group.add(far,near,new T.Mesh(geo,shader));scene.add(group,light);
  scene.fog=new T.Fog(0x123456,3,20);scene.background=new T.Color(0x010203);
  let last=read();
  for(let i=0;i<10;i++)assert.equal(read(),last);
  function check(edit){
    edit();
    const next=read();assert.notEqual(next,last,String(edit));
    assert.equal(read(),next);last=next;
  }
  check(()=>group.position.x++);
  check(()=>near.layers.toggle(3));check(()=>far.renderOrder++);
  check(()=>geo.index.needsUpdate=true);check(()=>geo.groups[0].materialIndex++);
  check(()=>geo.setDrawRange(3,9));
  check(()=>paint.needsUpdate=true);check(()=>paint.roughness=.125);
  check(()=>far.material.reverse());check(()=>map.offset.x++);check(()=>map.matrix.elements[3]++);
  check(()=>uniforms.vectors.value[0].w++);check(()=>uniforms.vectors.value[1].elements[7]++);
  check(()=>uniforms.vectors.value[2].x++);check(()=>uniforms.offsets.value[1]++);
  check(()=>light.groundColor.g+=.125);check(()=>scene.fog.near++);check(()=>scene.background.b+=.05);
  check(()=>volume.origin.z++);check(()=>volume.starShadows[0][0].constant++);
  check(()=>volume.environment.floorShadows[0][0].normal.z++);
  check(()=>volume.starShadows.push(volume.environment.floorShadows.pop()));
  check(()=>group.visible=false);
  near.position.y++;assert.equal(read(),last);
  check(()=>group.visible=true);
  const next=read(8);assert.notEqual(next,last);assert.equal(read(8),next);
});

test('a failed scan cannot publish a partial revision and dynamic maps never reuse',()=>{
  const {scene,read}=fixture(),mesh=new T.Mesh();
  scene.add(mesh);
  const last=read(),visit=scene.traverseVisible;
  scene.traverseVisible=function(cb){visit.call(this,cb);throw new Error('interrupted');};
  assert.throws(()=>read(),/interrupted/);
  scene.traverseVisible=visit;
  const recovered=read();assert.notEqual(recovered,last);assert.equal(read(),recovered);
  mesh.material.map=new T.Texture();mesh.material.map.isVideoTexture=true;
  assert.notEqual(read(),read());
  mesh.material.map.isVideoTexture=false;mesh.material.map.isRenderTargetTexture=true;
  assert.notEqual(read(),read());
  mesh.material.map=null;
  const done=read();assert.equal(read(),done);
});

test('one-shot comparisons prepare current world matrices without collecting a revision',()=>{
  const code=readFileSync(new URL('../plate/plate-render.js',import.meta.url),'utf8');
  const draw=code.match(/    function drawOuterSphere\([^]*?\n    \}/)?.[0];
  assert.ok(draw);assert.match(code,/options\.compareFrame\('sphere',drawOuterSphere\(false\)/);
  const {scene,volume}=fixture(),mesh=new T.Mesh(),calls=[];
  scene.add(mesh);mesh.position.x=17;
  const context={T,scene,volume,state:{tick:1},canvas:{width:200,height:144},lens:{},camera:{},paintInward(){},
    sourceRevision:null,hudSourceRevision:null,avatarHud:null,eyeBody:{mesh:{visible:false}},
    carSourceRevision:null,measuredCar:null,cutScene:new T.Scene(),
    sphereComparison:{draw(...args){calls.push([args.at(-1),mesh.matrixWorld.elements[12]]);return true;}},
    createSphereSourceRevision};
  const render=runInNewContext(draw+';drawOuterSphere',context);
  assert.equal(render(false),true);assert.equal(context.sourceRevision,null);
  render();render();mesh.position.x=18;render();
  assert.deepEqual(calls,[[undefined,17],['1/-1',17],['1/-1',17],['2/-1',18]]);
  // A close vehicle shares the resident's pass outside the scanned scene.
  // Its heading can change with the main tick and the eye held still.
  const owned=new Set(),fleet=createVehicleFleet(T,x=>{owned.add(x);return x;});
  context.measuredCar=fleet.create('car');context.cutScene.add(context.measuredCar);
  render(false);assert.equal(context.carSourceRevision,null);
  render();render();context.measuredCar.rotation.y=.73;render();
  context.cutScene.remove(context.measuredCar);render();
  assert.deepEqual(calls.slice(4).map(([key])=>key),[undefined,'2/-1/car/1','2/-1/car/1','2/-1/car/2','2/-1']);
  for(const item of owned)item.dispose();
});

test('a stationary Outer Sphere recaptures resized, pressed and replaced avatar widgets',t=>{
  // Run the normal projection and cubeface passes against an inert submission
  // sink. No graphics context or pixel readback is involved.
  const doc={createElement:()=>Object.assign(new EventTarget(),{ownerDocument:doc,style:{},dataset:{},
    append(){},remove(){},setAttribute(){},replaceChildren(){},getContext:()=>({
      createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){},drawImage(){}})})};
  const canvas=Object.assign(doc.createElement(),{clientWidth:640,clientHeight:360,width:640,height:360,after(){}});
  let target=null,vehicle,submitted;
  class Sink{
    capabilities={isWebGL2:true,maxTextureSize:2048,maxCubemapSize:512,maxFragmentUniforms:256};
    domElement=canvas;xr={enabled:false};autoClear=true;clippingPlanes=[];
    getContext(){return {MAX_VIEWPORT_DIMS:1,MAX_RENDERBUFFER_SIZE:2,getParameter:key=>key===1?[8192,8192]:8192};}
    getClearColor(c){return c.set(0);}
    getClearAlpha(){return 1;}
    getRenderTarget(){return target;}
    setRenderTarget(t){target=t;}
    getActiveCubeFace(){return 0;}
    getActiveMipmapLevel(){return 0;}
    setClearColor(){}clear(){}setDrawingBufferSize(){}dispose(){}
    render(scene){
      const hud=scene.children.find(child=>child.name==='Avatar HUD');
      if(!hud)return;
      vehicle=hud;
      const mesh=hud.children[0].children[0]?.children[0];
      submitted=mesh&&{width:mesh.scale.x,ink:mesh.material.color.getHex(),x:mesh.matrixWorld.elements[12]};
    }
  }
  let renderer;
  t.after(()=>renderer?.destroy());
  const engine={...T,WebGLRenderer:Sink,TextureLoader:class{load(){return new T.Texture();}}};
  for(const [key,value] of Object.entries({THREE:engine,document:doc,window:new EventTarget(),
    devicePixelRatio:1,localStorage:{getItem:()=>null,setItem(){}}})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
  }
  function widget(x,width){
    const key={offsetLeft:4,offsetTop:2,offsetWidth:width-8,offsetHeight:38,
      hasAttribute:k=>k==='data-held'&&key.held,getAttribute:()=>null};
    return {children:[key],dataset:{},offsetLeft:x,offsetTop:72,offsetWidth:width,offsetHeight:42,
      style:{setProperty(k,v){this[k]=v;},removeProperty(k){delete this[k];}},
      classList:{contains:()=>false},removeAttribute(){delete this.dataset.avatarPlane;}};
  }
  const node=widget(176,116),groups=[node],key=node.children[0];
  const hudRoot={dataset:{},querySelectorAll:s=>s==='.cb-widgets .cb-widget'?groups:[]};
  const map={id:'stationary-view',space:{floor:100},spawn:[20,100],platforms:[]};
  const actor={x:20,y:100,z:-1,lookX:0,lookZ:1,lookPitch:0,lookRoll:0,facing:1};
  const state={mapId:map.id,map,actor,mode:'play',tick:17,devices:[],arrival:4};
  renderer=createPlateRenderer(canvas,{hudRoot});
  renderer.setView('director');renderer.setZoom(.5);renderer.fields.setOuterComparison(true);
  const options={reducedMotion:true,avatarHud:true};
  function draw(){
    renderer.draw(state,options);
    return renderer.sphereComparison().captures;
  }
  const first=draw(),initial=submitted;
  assert.equal(initial.width,108);
  assert.equal(draw(),first);
  node.offsetWidth+=50;key.offsetWidth+=50;
  const resized=draw();
  assert.equal(vehicle.children[0].children[0].children[0].scale.x,158);
  assert.equal(submitted.width,158,'the retained sphere must use the new face width');
  assert.equal(resized,first+1);
  assert.equal(draw(),resized);
  key.held=true;
  assert.equal(draw(),resized+1);
  assert.notEqual(submitted.ink,initial.ink);
  assert.equal(draw(),resized+1);
  groups[0]=widget(482,92);
  assert.equal(draw(),resized+2);
  assert.equal(node.dataset.avatarPlane,undefined);
  assert.equal(submitted.width,84);
  assert.notEqual(submitted.x,initial.x);
  groups.length=0;
  assert.equal(draw(),resized+3);
  assert.equal(vehicle.visible,false);
  assert.equal(draw(),resized+3);
  groups.push(node);
  assert.equal(draw(),resized+4);
  options.avatarHud=false;
  assert.equal(draw(),resized+5);
  assert.equal(vehicle.visible,false);
  assert.equal(draw(),resized+5);
});
