import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {createAvatarDepth,updateDisplayProgram} from '../plate/avatar-depth.js';
import {buildCourt,court,sharedGameStart} from '../plate/arcade-court.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const allFaces=[0,1,2,3,4,5];

function captureFixture(stage,onFace=()=>{},engine=T,capabilities={}){
  const eye=new T.Vector3(),events=new EventTarget(),faces=[];
  let face=0,target=null;
  const renderer={domElement:events,capabilities:{maxCubemapSize:512,...capabilities},xr:{enabled:false},autoClear:true,
    getClearColor(){},getClearAlpha:()=>1,setClearColor(){},clear(){},getRenderTarget:()=>target,
    getActiveCubeFace:()=>face,getActiveMipmapLevel:()=>0,setRenderTarget(t,i=0){target=t;face=i;},
    render(scene,lens){faces.push(face);onFace(scene,lens,face);}};
  const depth=createAvatarDepth(engine,renderer,stage);
  return {eye,events,capture(forward=null,far=5000,display=null,near=null){
    faces.length=0;depth.capture(eye,far,forward,display,near);return [...faces];
  },dispose:depth.dispose,patchShader:depth.patchShader};
}

test('a moving world cut refreshes crossing depth writers and restores the uncut inspection capture',()=>{
  const stage=new T.Group(),box=new T.Mesh(new T.BoxGeometry(4,4,4),new T.MeshBasicMaterial());
  box.position.z=12;stage.add(box);
  const near=new T.Plane(new T.Vector3(0,0,1),-8),eligible=[];
  const f=captureFixture(stage,(scene,lens,face)=>{if(face===4)eligible.push(scene.children.some(mesh=>lens.layers.test(mesh.layers)));});
  try{
    assert.deepEqual(f.capture(),allFaces);
    const draw=()=>f.capture(null,5000,null,near);
    assert.deepEqual(draw(),[],'cut ahead of the eye still leaves the entire box visible');
    near.constant=-11;assert.deepEqual(draw(),[4]);
    near.constant=-12;assert.deepEqual(draw(),[4],'same membership, changed visible fragments');
    assert.deepEqual(draw(),[]);
    near.constant=-15;assert.deepEqual(draw(),[4]);
    near.constant=-16;assert.deepEqual(draw(),[],'fully discarded box stays out of the cached face');
    assert.deepEqual(f.capture(),[4]);
    assert.deepEqual(eligible,[true,true,true,false,true]);
  }finally{f.dispose();}
});

test('foot clearance keeps distant lateral writers and refreshes a writer crossing the edge of the eye box',()=>{
  const stage=new T.Group(),geometry=new T.BoxGeometry(4,4,4),material=new T.MeshBasicMaterial();
  const edge=new T.Mesh(geometry,material),distant=new T.Mesh(geometry,material);
  edge.position.set(16,0,4);distant.position.set(-40,0,4);stage.add(edge,distant);
  const near=new T.Plane(new T.Vector3(0,0,1),0);
  const f=captureFixture(stage);
  try{
    assert.deepEqual(f.capture(),allFaces);
    const draw=()=>f.capture(null,5000,null,near);
    assert.deepEqual(draw(),[]);
    near.constant=-8;assert.deepEqual(draw(),[0]);
    near.constant=-10;assert.deepEqual(draw(),[]);
    assert.deepEqual(f.capture(),[0]);
    distant.position.x=-42;assert.deepEqual(draw(),[0,1],'far writer still participates behind the shifted plane');
  }finally{f.dispose();}
});

test('stationary writers reuse exact box membership and restore the proxy mask after live revisions',()=>{
  let visits=0,proxy;
  const counted={...T,Box3:class extends T.Box3 {
    intersectsBox(other){visits++;return super.intersectsBox(other);}
  }};
  const stage=new T.Group(),mesh=new T.Mesh(new T.BoxGeometry(2,2,2),new T.MeshBasicMaterial());
  mesh.position.z=-12;stage.add(mesh);
  const near=new T.Plane(new T.Vector3(0,0,-1),0),forward=new T.Vector3(0,0,-1);
  const lens=new T.PerspectiveCamera(46,1,1,5000);
  const f=captureFixture(stage,scene=>{proxy??=scene.children[0];},counted);
  const draw=()=>{visits=0;return f.capture(forward,5000,lens,near);};
  try{
    draw();draw();draw();
    assert.equal(visits,0);
    assert.equal(proxy.layers.mask,32);
    proxy.layers.mask=0;
    assert.deepEqual(draw(),[]);
    assert.equal(proxy.layers.mask,32);
    for(const mutate of [
      ()=>{mesh.material.side=T.BackSide;},
      ()=>{mesh.material.needsUpdate=true;},
      ()=>{mesh.geometry.attributes.uv.needsUpdate=true;},
      ()=>{mesh.geometry.attributes.position.needsUpdate=true;},
      ()=>{mesh.geometry.index.needsUpdate=true;},
      ()=>{mesh.geometry.setDrawRange(0,3);},
      ()=>{mesh.frustumCulled=false;},
      ()=>{stage.position.x=1;}
    ]){
      mutate();
      assert.deepEqual(draw(),[5]);
      assert.equal(visits,1);
      assert.deepEqual(draw(),[]);assert.equal(visits,0);
    }
    lens.fov=58;lens.updateProjectionMatrix();draw();assert.equal(visits,1);
    draw();assert.equal(visits,0);
    near.constant=-16;draw();assert.equal(proxy.layers.mask,0);
    draw();draw();assert.equal(visits,0);
    proxy.layers.mask=63;draw();assert.equal(proxy.layers.mask,0);
    near.constant=0;draw();assert.equal(proxy.layers.mask,32);
    draw();draw();
    forward.negate();draw();assert.equal(visits,1);assert.equal(proxy.layers.mask,0);
    forward.negate();draw();assert.equal(proxy.layers.mask,32);
    draw();f.eye.x=2;draw();assert.equal(visits,1);
  }finally{f.dispose();}
});

test('an excluded writer can change cube faces while hidden and return on a stationary turn',()=>{
  let visits=0;
  const counted={...T,Box3:class extends T.Box3 {
    intersectsBox(other){visits++;return super.intersectsBox(other);}
  }};
  const stage=new T.Group(),mesh=new T.Mesh(new T.BoxGeometry(2,2,2),new T.MeshBasicMaterial());
  mesh.position.z=12;stage.add(mesh);
  const forward=new T.Vector3(0,0,-1),near=new T.Plane(new T.Vector3(0,1,0),100),seen=[];
  const f=captureFixture(stage,(scene,lens,face)=>{
    for(const proxy of scene.children)seen.push([face,proxy.layers.mask,proxy.geometry.drawRange.count]);
  },counted);
  const draw=()=>{seen.length=visits=0;return f.capture(forward,5000,null,near);};
  try{
    draw();assert.deepEqual(seen,[]);
    mesh.geometry.attributes.uv.needsUpdate=true;
    mesh.geometry.index.needsUpdate=true;
    mesh.geometry.setDrawRange(0,6);
    for(const x of [5,12,30]){
      f.eye.x=x;draw();assert.deepEqual(seen,[]);
      assert.equal(visits,0,'existing exclusion precedes foot clearance');
    }
    forward.negate();draw();assert.deepEqual(seen,[[1,2,6]]);
    assert.deepEqual(draw(),[]);
    mesh.geometry.index.needsUpdate=true;assert.deepEqual(draw(),[1]);
    forward.negate();draw();assert.deepEqual(seen,[]);
    f.eye.x=0;draw();assert.deepEqual(seen,[]);
    stage.position.z=-24;draw();assert.deepEqual(seen,[[5,32,6]]);
    stage.position.z=0;draw();assert.deepEqual(seen,[]);
    f.eye.x=32;draw();assert.deepEqual(seen,[]);
    seen.length=0;f.capture();assert.deepEqual(seen,[[1,2,6]]);
  }finally{f.dispose();}
});

test('a moving cabinet crosses stationary clipping planes without inheriting a cached mask',()=>{
  const stage=new T.Group(),parent=new T.Group();
  const mesh=new T.Mesh(new T.BoxGeometry(2,2,2),new T.MeshBasicMaterial());
  stage.add(parent);parent.add(mesh);
  parent.position.x=60;parent.position.z=8;
  const forward=new T.Vector3(0,0,1),seen=[];
  const f=captureFixture(stage,(scene,lens,face)=>{
    if(face===0)seen.push(scene.children.filter(m=>lens.layers.test(m.layers)).map(m=>m.matrixWorld.elements[14]));
  });
  try{
    const hold=()=>{f.capture(forward);assert.deepEqual(f.capture(forward),[]);};
    hold();parent.position.z=-8;hold();
    parent.position.z=8;hold();
    mesh.material.visible=false;hold();
    mesh.material.visible=true;hold();
    assert.deepEqual(seen,[[8],[],[8],[8]]);
  }finally{f.dispose();}
});

test('the packed eye distance samples each normalized byte at the available fragment precision',()=>{
  for(const precision of ['highp','mediump']){
    const stage=new T.Group(),depth=createAvatarDepth(T,{capabilities:{maxCubemapSize:512,precision}},stage);
    try{
      const shader={uniforms:{},fragmentShader:'void main(){}'};
      depth.patchShader(shader,'point');
      assert.ok(shader.fragmentShader.includes('uniform '+precision+' samplerCube avatarDepthMap;'));
    }finally{depth.dispose();}
  }
});

test('the highp cube writer measures the sampled plane at the texel center before any discard',t=>{
  // Registered tee triangle 73, relative to the eye at block 60. At 411×849
  // the display pixel (205,365) reads negative-Z texel (295,193).
  const triangle=[[3096,-466,255],[-468,411,-1483],[48,-271,955]];
  const geometry=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(triangle.flat(),3));
  const material=new T.MeshBasicMaterial(),mesh=new T.Mesh(geometry,material),stage=new T.Group();
  mesh.position.set(64,5,-5670);stage.add(mesh);
  let lens,writer;
  const fixture=captureFixture(stage,(scene,camera,side)=>{
    if(side===5){lens=camera;writer=scene.children[0].material;}
  },T,{isWebGL2:true,precision:'highp'});
  t.after(()=>{fixture.dispose();geometry.dispose();material.dispose();});
  fixture.eye.copy(mesh.position);
  fixture.capture(null,393394);
  const shader={...T.ShaderLib.distanceRGBA,uniforms:{}};
  writer.onBeforeCompile(shader);
  assert.match(shader.vertexShader,/vWorldPosition\s*=\s*mvPosition\.xyz/);
  const code=shader.fragmentShader;
  assert.ok(code.indexOf('dFdy(')<code.indexOf('discard'));
  // Match the generated expressions even when local names change.
  const locals=new Map([...code.matchAll(/\b(?:vec3|float)\s+(\w+)\s*=\s*([^;]+);/g)]
    .map(([,name,expr])=>[expr.replace(/\s/g,''),name]));
  const name=expr=>{assert.ok(locals.has(expr),expr);return locals.get(expr);};
  const normal=name('cross(dFdx(vWorldPosition),dFdy(vWorldPosition))');
  const ray=name('vec3(gl_FragCoord.xy*(2.0/avatarDepthSize)-1.0,-1.0)');
  const n=name('dot('+normal+',vWorldPosition)'),d=name('dot('+normal+','+ray+')');
  const range=name(n+'*'+d+'>0.0?length('+ray+')*('+n+'/'+d+'):length(vWorldPosition)');
  assert.equal(name(range),'dist');
  assert.match(code,/gl_FragDepthEXT\s*=\s*dist\s*;\s*gl_FragColor\s*=\s*packDepthToRGBA\(\s*dist\s*\)/);

  const size=shader.uniforms.avatarDepthSize.value;
  const center=new T.Vector3(2*295.5/size-1,2*193.5/size-1,-1);
  const vertices=triangle.map(pt=>new T.Vector3(...pt).add(mesh.position).applyMatrix4(lens.matrixWorldInverse));
  const hit=new T.Ray(new T.Vector3(),center.clone().normalize()).intersectTriangle(...vertices,true,new T.Vector3());
  assert.ok(hit);
  // The original interpolated range and both readings came from the same
  // camera and geometry. Construct a point on the plane at the old range.
  const old=826.3742065429688,read=826.48291015625,corrected=826.48486328125;
  const plane=new T.Plane().setFromCoplanarPoints(...vertices);
  const foot=plane.coplanarPoint(new T.Vector3());
  const point=hit.clone().sub(foot).setLength(Math.sqrt(old*old-foot.lengthSq())).add(foot);
  function derivative(x,y){
    const direction=point.clone().divideScalar(-point.z).add(new T.Vector3(x*2/size,y*2/size,0));
    return new T.Ray(new T.Vector3(),direction.normalize()).intersectPlane(plane,new T.Vector3()).sub(point);
  }
  const axis=derivative(1,0).cross(derivative(0,1));
  const projected=center.length()*axis.dot(point)/axis.dot(center);
  assert.ok(Math.abs(projected-hit.length())<1e-7);
  assert.ok(Math.abs(corrected-hit.length())<.002 && Math.abs(read-hit.length())<.002);
  const reader={uniforms:{},fragmentShader:'void main(){}'};
  fixture.patchShader(reader,'point');
  const gate=reader.fragmentShader.replace(/\s/g,'').match(/\w+>\w+\+max\(([\d.]+),\w+\*([\d.]+)\)/);
  assert.ok(gate);assert.deepEqual(gate.slice(1).map(Number),[.035,.00008]);
  const rejected=stored=>read>stored+Math.max(+gate[1],stored*gate[2]);
  assert.ok(rejected(old));
  assert.ok(!rejected(projected) && !rejected(corrected));
});

test('centered distance preserves the eye gate, cutouts, custom discards and precision fallbacks',t=>{
  const map=new T.Texture(),cutout=new T.MeshBasicMaterial({alphaMap:map,alphaTest:.25,transparent:true});
  const custom=new T.ShaderMaterial({fragmentShader:'void main(){if(gl_FragCoord.x<2.)discard;gl_FragColor=vec4(1.);}'});
  const stage=new T.Group(),geometry=new T.BoxGeometry(2,2,2),mesh=new T.Mesh(geometry,[cutout,custom]);
  mesh.position.z=-10;stage.add(mesh);
  t.after(()=>{for(const resource of [map,cutout,custom,geometry])resource.dispose();});
  for(const [isWebGL2,precision,centered] of [[true,'highp',true],[true,'mediump',false],[false,'highp',false]]){
    let pair;
    const fixture=captureFixture(stage,(scene,lens,face)=>{
      if(face===5)pair=scene.children[0].material;
    },T,{isWebGL2,precision});
    t.after(fixture.dispose);
    fixture.capture(null,5000,null,new T.Plane(new T.Vector3(0,0,-1),-10));
    const [writer,original]=pair,shader={...T.ShaderLib.distanceRGBA,uniforms:{}};
    writer.onBeforeCompile(shader);
    assert.equal(writer.alphaMap,map);assert.equal(writer.alphaTest,.25);
    const fragment=shader.fragmentShader;
    assert.match(fragment,/<alphamap_fragment>[\s\S]*<alphatest_fragment>[\s\S]*gl_FragDepthEXT/);
    assert.equal(fragment.includes('dFdx('),centered);
    if(!centered){
      assert.match(shader.vertexShader,/vWorldPosition\s*=\s*worldPosition\.xyz/);
      assert.match(fragment,/length\(\s*vWorldPosition\s*-\s*referencePosition\s*\)/);
    }
    assert.equal(original.vertexShader,custom.vertexShader);
    assert.doesNotMatch(original.fragmentShader,/dFdx|dFdy/);
    assert.match(original.fragmentShader,/void\s+(\w+)\(\)\s*\{if\(gl_FragCoord\.x<2\.\)discard;[\s\S]*\1\(\);[\s\S]*gl_FragDepthEXT/);
    assert.equal(original.uniforms.avatarWriterNear,shader.uniforms.avatarWriterNear);
    assert.equal(shader.uniforms.avatarWriterNear.value.w,-10);
    for(const source of [fragment,original.fragmentShader]){
      assert.match(source,/gl_FragCoord\.w\*16\.0>=1\.0\s*&&\s*dot\(avatarWriterNear,[^;]+<0\.0\)discard;/);
    }
  }
});

test('a changed depth writer refreshes its previous and current faces, even across camera turns',()=>{
  const stage=new T.Group(),mat=new T.MeshBasicMaterial(),shape=new T.BoxGeometry(2,2,2);
  const solid=()=>new T.Mesh(shape,mat),mover=solid(),west=solid();
  const fixed=new T.Mesh(shape,new T.MeshBasicMaterial());
  mover.position.x=20;west.position.x=-20;fixed.position.y=20;stage.add(mover,west,fixed);
  const f=captureFixture(stage);
  try{
    assert.deepEqual(f.capture(),allFaces);assert.deepEqual(f.capture(),[]);
    mover.position.x++;assert.deepEqual(f.capture(),[0]);
    mover.position.set(20,20,0);assert.deepEqual(f.capture(),[0,2]);
    mover.position.x=0;assert.deepEqual(f.capture(),[0,2]);
    mat.side=T.DoubleSide;assert.deepEqual(f.capture(),[1,2]);
    mover.visible=false;assert.deepEqual(f.capture(),[2]);
    west.position.x--;assert.deepEqual(f.capture(new T.Vector3(1,0,0)),[]);
    assert.deepEqual(f.capture(new T.Vector3(-1,0,0)),[1]);
    west.material.depthWrite=false;assert.deepEqual(f.capture(),[1]);
    west.material.depthWrite=true;assert.deepEqual(f.capture(),[1]);
    stage.remove(west);assert.deepEqual(f.capture(),[1]);
    f.eye.x=1;assert.deepEqual(f.capture(),allFaces);
    assert.deepEqual(f.capture(null,100),allFaces);
    f.events.dispatchEvent(new Event('webglcontextrestored'));assert.deepEqual(f.capture(null,100),allFaces);
  }finally{f.dispose();}
});

test('display hook updates preserve warm eye faces across explicit material revisions',()=>{
  const stage=new T.Group(),material=new T.MeshBasicMaterial(),mesh=new T.Mesh(new T.BoxGeometry(2,2,2),material);
  mesh.position.x=40;stage.add(mesh);
  const f=captureFixture(stage);
  try{
    assert.deepEqual(f.capture(),allFaces);
    updateDisplayProgram(material);updateDisplayProgram(material);
    assert.deepEqual(f.capture(),[]);
    material.needsUpdate=true;updateDisplayProgram(material);
    assert.deepEqual(f.capture(),[0]);
    updateDisplayProgram(material);material.needsUpdate=true;
    assert.deepEqual(f.capture(),[0]);
    material.side=T.DoubleSide;updateDisplayProgram(material);
    assert.deepEqual(f.capture(),[0]);
    material.alphaTest=.5;updateDisplayProgram(material);
    assert.deepEqual(f.capture(),[0]);
    assert.deepEqual(f.capture(),[]);
  }finally{f.dispose();}
});

test('distance writers skip unused color samples and restore live UV cutouts without changing the source',t=>{
  const stage=new T.Group(),map=new T.Texture(),alphaMap=new T.Texture(),geometry=new T.BoxGeometry(2,2,2);
  const source=new T.MeshBasicMaterial({map,alphaMap,side:T.DoubleSide}),mesh=new T.Mesh(geometry,source);
  mesh.position.x=40;stage.add(mesh);
  let writer;
  const f=captureFixture(stage,(scene,lens,face)=>{if(face===0)writer=scene.children[0];});
  t.after(()=>{f.dispose();geometry.dispose();source.dispose();map.dispose();alphaMap.dispose();});
  assert.deepEqual(f.capture(),allFaces);
  assert.equal(writer.material.map,null);
  assert.equal(writer.material.alphaMap,null);
  assert.equal(writer.material.side,T.DoubleSide);
  map.repeat.x=2;alphaMap.offset.y=.3;alphaMap.needsUpdate=true;
  assert.deepEqual(f.capture(),[]);
  geometry.attributes.uv.setXY(0,.3,.5);geometry.attributes.uv.needsUpdate=true;
  source.side=T.BackSide;
  assert.deepEqual(f.capture(),[0]);
  assert.equal(writer.material.side,T.BackSide);
  assert.equal(writer.geometry.attributes.uv,geometry.attributes.uv);
  assert.equal(source.map,map);assert.equal(source.alphaMap,alphaMap);
  source.alphaTest=.6;
  assert.deepEqual(f.capture(),[0]);
  assert.equal(writer.material.map,map);assert.equal(writer.material.alphaMap,alphaMap);
  assert.equal(writer.material.alphaTest,.6);
  alphaMap.offset.x=.4;
  assert.deepEqual(f.capture(),[0]);
  assert.deepEqual(f.capture(),[]);
  source.alphaMap=null;source.transparent=true;
  assert.deepEqual(f.capture(),[0]);
  map.rotation=.2;
  assert.deepEqual(f.capture(),[0]);
  source.transparent=false;source.alphaTest=0;
  assert.deepEqual(f.capture(),[0]);
  assert.equal(writer.material.map,null);
});

test('displacement retains the color UV transform and custom depth shaders retain their sampled discards',t=>{
  const stage=new T.Group(),map=new T.Texture(),alphaMap=new T.Texture(),height=new T.Texture();
  map.offset.set(.2,.7);alphaMap.rotation=.4;height.repeat.set(3,2);
  const source=new T.MeshStandardMaterial({map,alphaMap,displacementMap:height,displacementScale:3});
  const custom=new T.ShaderMaterial({uniforms:{ink:{value:map},alphaCutoff:{value:.2}},
    vertexShader:'varying vec2 tex;void main(){tex=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'uniform sampler2D ink;uniform float alphaCutoff;varying vec2 tex;void main(){if(texture2D(ink,tex).a<alphaCutoff)discard;gl_FragColor=vec4(1.);}'});
  const geometry=new T.BoxGeometry(2,2,2),mesh=new T.Mesh(geometry,[source,custom]);
  mesh.position.x=40;stage.add(mesh);
  let writer;
  const f=captureFixture(stage,(scene,lens,face)=>{if(face===0)writer=scene.children[0];});
  t.after(()=>{f.dispose();for(const resource of [map,alphaMap,height,source,custom,geometry])resource.dispose();});
  assert.deepEqual(f.capture(),allFaces);
  const [surface,shader]=writer.material;
  assert.equal(surface.map,map);assert.equal(surface.alphaMap,alphaMap);assert.equal(surface.displacementMap,height);
  assert.equal(surface.displacementScale,3);
  assert.equal(shader.vertexShader,custom.vertexShader);
  assert.match(shader.fragmentShader,/texture2D\(ink,tex\).a<alphaCutoff\)discard/);
  assert.equal(shader.uniforms.ink,custom.uniforms.ink);
  source.displacementMap=null;custom.uniforms.alphaCutoff.value=.7;
  assert.deepEqual(f.capture(),allFaces);
  assert.equal(surface.map,null);assert.equal(surface.alphaMap,null);assert.equal(surface.displacementMap,null);
  assert.equal(shader.uniforms.alphaCutoff.value,.7);
});

test('depth membership tracks edited vertices, group ranges, shared geometry and uncertain vertex positions',()=>{
  const stage=new T.Group(),geo=new T.BoxGeometry(2,2,2),mat=new T.MeshBasicMaterial();
  const mesh=new T.Mesh(geo,[mat]);mesh.position.x=50;stage.add(mesh);
  const other=new T.Mesh(geo,mat);other.position.z=50;stage.add(other);
  const f=captureFixture(stage);
  try{
    f.capture();assert.deepEqual(f.capture(),[]);
    geo.groups[0].count=0;assert.deepEqual(f.capture(),[0]);
    const attr=geo.attributes.position;
    geo.computeBoundingBox(); // Deliberately leave Three's geometry box stale.
    for(let i=0;i<attr.count;i++)attr.setX(i,attr.getX(i)-101);
    attr.needsUpdate=true;
    assert.deepEqual(f.capture(),[0,1,4]);
    mesh.material=new T.ShaderMaterial();assert.deepEqual(f.capture(),allFaces);
    assert.deepEqual(f.capture(),allFaces); // A vertex uniform can move the surface arbitrarily.
    stage.remove(mesh);assert.deepEqual(f.capture(),allFaces);
    const instanced=new T.InstancedMesh(geo,mat,2);stage.add(instanced);
    assert.deepEqual(f.capture(),allFaces);assert.deepEqual(f.capture(),[]);
    instanced.instanceMatrix.needsUpdate=true;assert.deepEqual(f.capture(),allFaces);
    stage.remove(instanced);assert.deepEqual(f.capture(),allFaces);
    const oldUv=geo.attributes.uv;geo.setAttribute('uv',oldUv.clone());
    assert.deepEqual(f.capture(),[1]);
    mat.displacementMap=new T.Texture();assert.deepEqual(f.capture(),allFaces);
  }finally{f.dispose();}
});

test('a side cube face restores rear ground when a stationary avatar turns; a texel on the seam is retained',()=>{
  const stage=new T.Group(),geo=new T.BoxGeometry(1,1,.05),material=new T.MeshBasicMaterial();
  for(const z of [-8,-.09]){
    const mesh=new T.Mesh(geo,material);mesh.position.set(100,0,z);stage.add(mesh);
  }
  let admitted=[];
  const f=captureFixture(stage,(scene,lens,face)=>{
    if(face===0)admitted=scene.children.filter(p=>lens.layers.test(p.layers)).map(p=>p.matrixWorld.elements[14]);
  });
  try{
    assert(f.capture(new T.Vector3(0,0,1)).includes(0));
    assert.deepEqual(admitted,[-.09]);
    assert(f.capture(new T.Vector3(0,0,-1)).includes(0));
    assert.deepEqual(admitted,[-8,-.09]);
    assert.deepEqual(f.capture(new T.Vector3(0,0,-1)),[]);
  }finally{f.dispose();}
});

test('detached and alternate lenses retain off-screen blockers between the observer and a visible target',()=>{
  const stage=new T.Group(),g=new T.BoxGeometry(1,1,1),m=new T.MeshBasicMaterial();
  for(const x of [20,-164]){
    const mesh=new T.Mesh(g,m);mesh.position.set(x,0,-20);stage.add(mesh);
  }
  const byFace=new Map(),seen=()=>new Set([...byFace.values()].flat());
  const fixture=captureFixture(stage,(scene,lens,i)=>{
    byFace.set(i,scene.children.filter(p=>lens.layers.test(p.layers)).map(p=>p.matrixWorld.elements[12]));
  });
  const lens=new T.PerspectiveCamera(20,1,10,400),forward=new T.Vector3(0,0,-1);
  try{
    lens.position.x=100;lens.updateMatrixWorld();
    const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse));
    assert(frustum.containsPoint(new T.Vector3(100,0,-100)));
    assert(!frustum.containsPoint(stage.children[0].position));
    fixture.capture(forward,500,lens);
    assert.deepEqual([...seen()],[20]);
    assert(byFace.get(0).includes(20)&&byFace.get(5).includes(20),'both cube faces at the diagonal seam');
    fixture.eye.x=-180;lens.position.x=-100;lens.updateMatrixWorld();
    byFace.clear();fixture.capture(forward,500,lens);
    assert.deepEqual([...seen()],[-164]);
    fixture.eye.x=0;lens.position.x=100;lens.updateMatrixWorld();
    byFace.clear();fixture.capture(forward,500,lens);
    assert.deepEqual([...seen()],[20]);
  }finally{fixture.dispose();}
});

test('camera-relative eye queries retain a blocker outside the physical display cone',()=>{
  const stage=new T.Group(),geometry=new T.BoxGeometry(1,1,1),material=new T.MeshBasicMaterial();
  for(const x of [50,-300]){
    const mesh=new T.Mesh(geometry,material);mesh.position.set(x,0,-50);stage.add(mesh);
  }
  const admitted=new Set();
  const fixture=captureFixture(stage,(scene,lens)=>{
    for(const mesh of scene.children)if(lens.layers.test(mesh.layers))admitted.add(mesh.matrixWorld.elements[12]);
  });
  const lens=new T.PerspectiveCamera(20,1,10,400);
  lens.position.x=120;lens.updateMatrixWorld();fixture.eye.x=100;
  // The screen center at (120,0,-100) can sample (0,0,-100). Its ray from the eye crosses (50,0,-50).
  try{
    fixture.capture(new T.Vector3(0,0,-1),500,lens);
    assert(admitted.has(50));assert(!admitted.has(-300));
  }finally{fixture.dispose();}
});

test('courtyard face selection covers an exhaustive Three frustum and box reference',t=>{
  const stage=new T.Group(),unit=new T.BoxGeometry(1,1,1);
  buildCourt(T,stage,resource=>resource,unit);
  const mover=new T.Mesh(unit,new T.MeshBasicMaterial());
  mover.position.set(sharedGameStart.x+40,-court.floor+16,sharedGameStart.z);
  stage.add(mover);
  const frustum=new T.Frustum(),projection=new T.Matrix4(),bounds=new T.Box3();
  let referenceCandidates=0,faceCandidates=0,referenceDraws=0,selectedDraws=0,visited=0;
  const f=captureFixture(stage,(scene,lens,face)=>{
    visited++;
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse));
    const identity=mesh=>mesh.geometry.uuid+'/'+mesh.matrixWorld.elements.join(',');
    const submitted=new Set(scene.children.map(identity));
    stage.traverseVisible(mesh=>{
      if(!mesh.isMesh || !mesh.material.depthWrite || mesh.material.transparent)return;
      const geometry=mesh.geometry;
      if(!geometry.boundingBox)geometry.computeBoundingBox();
      bounds.copy(geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
      const selected=submitted.has(identity(mesh));
      if(frustum.intersectsBox(bounds))assert.ok(selected,'intersects face '+face);
      referenceCandidates++;faceCandidates+=Number(selected);
      if(frustum.intersectsObject(mesh)){referenceDraws++;selectedDraws+=Number(selected);}
    });
  });
  try{
    for(let step=0;step<=20;step++){
      f.eye.set(sharedGameStart.x+step*2,-court.floor+16+step/2,sharedGameStart.z+step);
      f.capture();
    }
    assert.ok(faceCandidates<referenceCandidates/2);
    assert.ok(selectedDraws<referenceDraws);
    t.diagnostic(JSON.stringify({courtyardMeshes:stage.children.length,poses:21,faces:visited,
      referenceCandidates,faceCandidates,referenceDraws,selectedDraws}));
    mover.position.z++;
    assert.deepEqual(f.capture(),[5]);
  }finally{f.dispose();}
});

test('replaced writers stay alive during capture and retire on success, failure and an empty stage',()=>{
  const stage=new T.Group(),box=new T.Mesh(new T.BoxGeometry(2,2,2),new T.MeshBasicMaterial());
  box.position.z=12;stage.add(box);
  const released=new Set(),watched=new Set();
  let prior,active,paused=false;
  const f=captureFixture(stage,scene=>{
    if(!scene.children.length)return;
    if(prior)assert.equal(released.has(prior),false);
    active=scene.children[0].material;
    if(!watched.has(active)){
      watched.add(active);
      const writer=active;
      writer.addEventListener('dispose',()=>{assert.equal(released.has(writer),false);released.add(writer);});
    }
    if(paused)throw Error('interrupt capture');
  });
  try{
    f.capture();
    assert.ok(active?.isMeshDistanceMaterial);
    for(const interrupted of [false,true]){
      prior=active;
      box.material.dispose();
      box.material=new T.MeshBasicMaterial();
      paused=interrupted;
      if(paused)assert.throws(()=>f.capture(),/interrupt capture/);
      else f.capture();
      assert.notEqual(active,prior);
      assert.ok(released.has(prior));
      assert.ok(!released.has(active));
    }
    paused=false;
    stage.remove(box);f.capture();
    assert.equal(released.size,3);
  }finally{f.dispose();box.geometry.dispose();box.material.dispose();}
});
