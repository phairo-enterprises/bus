import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createRequire} from 'node:module';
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
    sourceRevision:null,eyeBody:{mesh:{visible:false}},
    sphereComparison:{draw(...args){calls.push([args.at(-1),mesh.matrixWorld.elements[12]]);return true;}},
    createSphereSourceRevision};
  const render=runInNewContext(draw+';drawOuterSphere',context);
  assert.equal(render(false),true);assert.equal(context.sourceRevision,null);
  render();render();mesh.position.x=18;render();
  assert.deepEqual(calls,[[undefined,17],['1/-1',17],['1/-1',17],['2/-1',18]]);
});
