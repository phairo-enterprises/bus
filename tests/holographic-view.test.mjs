import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {cameraBasis,stabilizeFollowFrame,setSecondViewEye,secondViewZoom} from '../plate/plate-camera.js';
import {createVisionVolume} from '../plate/vision-volume.js';
import {cabinetHologram} from '../plate/cabinet-hologram.js';
import {arcadeColors} from '../plate/arcade-palette.js';
import '../plate/observation-map.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js'),unit=29;
const viewport={width:640,height:360};
function recorder(){
  const fills=[],images=[],strokes=[],discs=[];
  let path=[];
  const ctx={clearRect(){fills.length=strokes.length=images.length=discs.length=0;},beginPath(){path=[];},
    moveTo(x,y){path.push([[x,y]]);},lineTo(x,y){path.at(-1).push([x,y]);},closePath(){},
    ellipse(x,y,rx,ry){discs.push([x,y,rx,ry]);},drawImage(...args){images.push(args);},
    fill(){fills.push({color:this.fillStyle,faces:path});},stroke(){strokes.push(this.strokeStyle);}};
  return {canvas:{getContext:()=>ctx},fills,strokes,discs,images};
}
const body=new T.Vector3(10,16,12);
const primary={x:body.x/unit,y:body.y/unit,z:body.z/unit,yaw:.5,pitch:.2,roll:.1};
function camera(eye=[0,55,210]){
  const c=new T.PerspectiveCamera(48,viewport.width/viewport.height,1,1000);
  c.position.set(...eye);c.lookAt(body);c.updateMatrixWorld();return c;
}

test('first person and closer follow stops keep the same holographic eye until optical distance matches',()=>{
  for(const sightline of ['elevated','level','shoulder']){
    const c=camera(),frame={arm:312,advance:0,lift:16,neutralPitch:.14,sightline};
    const reference=c.position.clone();
    for(const zoom of [5,4,3,2.1,2.01,2,1.7,1,.35]){
      c.position.copy(body);
      stabilizeFollowFrame(c,body,{...frame,zoom});
      setSecondViewEye(c,body,zoom>secondViewZoom?frame:null);
      c.updateMatrixWorld();
      const optical=cameraBasis(c),snap={cameraBasis:optical};
      const second=ObservationMap.cameraFor(snap,false),projected=ObservationMap.cameraFor(snap,true);
      assert.deepEqual(projected.eye,optical.eye);
      if(zoom===5)reference.copy(second.eye);
      if(zoom>=secondViewZoom)assert.ok(reference.distanceTo(second.eye)<1e-8,sightline+' at '+zoom);
      else assert.equal(second,optical);
      assert.equal(second.right,optical.right);assert.equal(second.up,optical.up);
    }
  }
});

test('a live authored triangle preserves size and all optical coordinates across pitch, roll and an off-center projection',()=>{
  const geometry=new T.BufferGeometry(),xyz=[-9,0,0,15,6,2,-4,14,-3];
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({side:T.DoubleSide,color:0xf02448}));
  mesh.rotation.set(.14,-.4,.22);mesh.position.copy(body);mesh.scale.set(1.3,.9,1.5);mesh.updateMatrixWorld();
  const solid={x:primary.x,y:primary.y,z:primary.z,w:2,h:1,d:1,model:mesh};
  for(const [yaw,pitch,roll] of [[0,0,0],[.6,.4,.9],[-.25,-.46,-.62]]){
    const c=camera();c.position.set(170*Math.sin(yaw),body.y+120*Math.sin(pitch),170*Math.cos(yaw));
    c.lookAt(body);c.rotateZ(roll);c.zoom=1.24;c.setViewOffset(800,450,45,28,640,360);c.updateMatrixWorld();
    const r=recorder();
    ObservationMap.draw(r.canvas,{primary,cameraBasis:cameraBasis(c),solids:[solid],
      cabinetHologram:(mesh,unit,limit)=>cabinetHologram(mesh,unit,limit,T)},{viewport,hidePortrait:true});
    assert.deepEqual([r.canvas.width,r.canvas.height],[640,360]);assert.equal(r.fills.length,1);
    const points=r.fills[0].faces[0];assert.equal(points.length,3);
    for(let i=0;i<3;i++){
      const p=new T.Vector3().fromBufferAttribute(geometry.attributes.position,i).applyMatrix4(mesh.matrixWorld).project(c);
      assert.ok(points.some(([x,y])=>Math.hypot(x-(1+p.x)*320,y-(1-p.y)*180)<1e-6));
    }
  }
  assert.ok(ObservationMap.meshLimit(200)>ObservationMap.meshLimit(8));geometry.dispose();mesh.material.dispose();
});

test('rear and beyond-wall round bodies retain their world footprints in the uncropped hologram',()=>{
  const c=camera([0,55,-240]);c.lookAt(0,16,0);c.updateMatrixWorld();
  const volume=createVisionVolume(T);volume.update({x:0,y:0,z:0,lookX:0,lookZ:1},{});
  const spheres=[{x:0,y:16,z:-64,size:14},{x:130,y:0,z:13000,size:60}];
  const solids=spheres.map(s=>({x:s.x/unit,y:s.y/unit,z:s.z/unit,w:s.size/unit,h:s.size/unit,d:s.size/unit,round:true,color:0xa85a23}));
  for(const s of spheres)assert.equal(volume.contains(new T.Vector3(s.x,s.y,s.z)),false);
  const r=recorder(),b=cameraBasis(c);
  ObservationMap.draw(r.canvas,{cameraBasis:b,primary,solids},{viewport,projection:true,hidePortrait:true});
  assert.equal(r.discs.length,2);
  for(const s of spheres){
    const point=new T.Vector3(s.x,s.y,s.z),depth=-point.clone().applyMatrix4(c.matrixWorldInverse).z;
    point.project(c);const radius=s.size*180*b.projection.y/(2*depth);
    assert.ok(r.discs.some(([x,y,rx,ry])=>Math.hypot(x-320*(1+point.x),y-180*(1-point.y),rx-radius,ry-radius)<1e-7));
  }
});

test('a fixed cinematic refreshes moving mesh transforms, tint and opacity cuts without a second player',()=>{
  const c=camera(),r=recorder();
  let reads=0;
  const mesh=new T.Mesh(new T.BoxGeometry(52,44,16),new T.MeshBasicMaterial({color:0x0c6695}));
  const frame={primary:{...primary},cameraBasis:cameraBasis(c),cabinetHologram:(root,u,n)=>cabinetHologram(root,u,n,T)};
  const terrain=[{minX:-120,maxX:120,minZ:-80,maxZ:80,floor:10,thickness:8,color:0x018899}];
  const scene={space:{terrainRevision:1}},options={viewport,terrain,scene,cinematic:true,hidePortrait:true,projection:true,
    readSolids(){
      reads++;
      return [{x:mesh.position.x/unit,y:0,z:0,w:52/unit,h:44/unit,d:16/unit,model:mesh}];
    }};
  function compare(time){
    ObservationMap.draw(r.canvas,frame,{...options,time});
    const ref=recorder();
    ObservationMap.draw(ref.canvas,frame,options);
    assert.deepEqual(r.fills,ref.fills);
    assert.deepEqual(r.strokes,ref.strokes);
    assert.equal(r.discs.length,0);
    return JSON.stringify(r.fills);
  }
  const start=compare(0);
  assert.ok(r.fills.length);
  frame.primary.x+=5;frame.primary.yaw+=1;
  ObservationMap.draw(r.canvas,frame,{...options,time:30});
  assert.equal(reads,2,'fixed background retained during live body motion');
  assert.equal(compare(300),start);
  mesh.position.x+=32;
  const shifted=compare(600);assert.notEqual(shifted,start);
  mesh.material.color.setHex(0xa21f16);
  const tinted=compare(900);assert.notEqual(tinted,shifted);
  mesh.material.side=T.DoubleSide;
  const both=compare(1200);assert.notEqual(both,tinted);
  c.position.x+=10;c.updateMatrixWorld();frame.cameraBasis=cameraBasis(c);
  assert.notEqual(compare(1201),both,'a lens change bypasses the reuse window immediately');
  const previous=reads;
  scene.space.terrainRevision++;
  ObservationMap.draw(r.canvas,frame,{...options,time:1202});
  assert.equal(reads,previous+1);
  mesh.geometry.dispose();mesh.material.dispose();
});

test('the film excludes text plates in the sight gaps and retains avatar sprites and the regular map',()=>{
  const image={width:384,height:64},portrait={width:32,height:32};
  const solid=source=>{
    const model=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(source)}));
    model.position.copy(body);model.scale.set(48,8,1);model.updateMatrixWorld();
    return {...primary,w:2,h:1,d:1,model};
  };
  const sign=solid(image),player=solid(portrait);
  sign.model.userData.hitUv=[0,1,0,1];
  const frame={primary,cameraBasis:cameraBasis(camera()),solids:[sign,player]};
  const r=recorder();
  ObservationMap.draw(r.canvas,frame,{viewport,projection:true,cinematic:true,hidePortrait:true});
  assert.deepEqual(r.images.map(row=>row[0]),[portrait]);
  ObservationMap.draw(r.canvas,frame,{viewport,projection:true,hidePortrait:true});
  assert.deepEqual(r.images.map(row=>row[0]),[image,portrait]);
  for(const {model} of frame.solids){model.material.map.dispose();model.material.dispose();}
});

test('near-plane triangles retain visible polygons and rejection bounds hold at every viewport edge',()=>{
  const c=camera();c.position.set(0,0,0);c.rotation.set(0,0,0);c.updateMatrixWorld();
  const lens=ObservationMap.makeLens(cameraBasis(c),640,360,1);
  const tri=(...points)=>points.map(([x,y,z])=>lens.camera({x,y,z}));
  const front=lens.clip(tri([-1,0,-4],[1,0,-4],[1,.1,3]),false);
  assert.ok(front.length>=3);
  for(const p of front){const {x,y}=lens.screen(p);assert.ok(x>=-1e-6 && x<=640.000001 && y>=-1e-6 && y<=360.000001);}
  assert.deepEqual(lens.clip(tri([0,0,1],[1,1,2],[1,0,4]),false),[]);
  assert.equal(lens.clip(tri([0,0,1],[0,0,-2]),true).length,2);
});

test('overlapping sheets saturate locally before resolving distant meshes and leave the open sightline intact',()=>{
  const c=camera([0,0,0]);c.rotation.set(0,0,0);c.updateMatrixWorld();
  const sheets=Array.from({length:10},(_,i)=>({
    x:0,y:0,z:-3-i*.16,w:1.5,h:1.5,d:.005,color:i%2?0x35c9df:0xe93f75
  }));
  const visibleModel={id:'visible'},hiddenModel={id:'behind the sheets'};
  const solid=(x,model)=>({x,y:0,z:-8,w:.12,h:.12,d:.05,model});
  const calls=[];
  const draw=walls=>ObservationMap.draw(recorder().canvas,{
    cameraBasis:cameraBasis(c),primary,solids:[solid(0,hiddenModel),solid(2.6,visibleModel),...walls],
    cabinetHologram(root){calls.push(root);return {parts:[]};}
  },{viewport,unitsPerMetre:1,hidePortrait:true});
  const stats=draw(sheets);
  assert.ok(stats.skippedModels>0);
  assert.deepEqual(calls,[visibleModel]);
  calls.length=0;
  draw(sheets.slice(0,1));
  assert.deepEqual(calls,[hiddenModel,visibleModel]);
});

test('a single mesh can exceed the shadow budget on only part of a face',()=>{
  const cameraBasis={eye:{x:0,y:0,z:0},forward:{x:0,y:0,z:1},up:{x:0,y:1,z:0},right:{x:1,y:0,z:0},
    projection:{x:1,y:1,offsetX:0,offsetY:0}};
  const mesh={},material={opacity:1},fills=[],stack=[];
  let mask=[],path=[];
  const ctx={clearRect(){fills.length=0;},beginPath(){path=[];},moveTo(){},lineTo(){},closePath(){},
    rect(...v){path.push(v);},save(){stack.push(mask);},restore(){mask=stack.pop();},
    clip(rule){
      assert.equal(rule,'evenodd');
      assert.deepEqual(path[0],[0,0,64,64]);
      mask=path.slice(1);
    },
    fill(){fills.push({mask,color:this.fillStyle,alpha:this.globalAlpha});}};
  const canvas={getContext:()=>ctx};
  const paint=geometry=>ObservationMap.draw(canvas,{cameraBasis,primary},{
    selection:{geometry},unitsPerMetre:1,viewport:{width:64,height:64},projection:true,hidePortrait:true});
  // All faces have the same projected triangle, including one whose near
  // edge lies in front of the flat face despite the farther mean depth.
  function face(i,z){
    const points=[[-1,1],[1,1],[0,-1]].map(([x,y])=>{
      const d=typeof z==='number'?z:z(x);
      return {x:x*d,y:y*d,z:d};
    });
    return {mesh,material,points,opacityScale:1,color:0x100000*(i+1)};
  }
  const near=Array.from({length:ObservationMap.layerLimit-1},(_,i)=>face(i,2+i));
  const flat=face(7,12),tilted=face(8,x=>1/(1/12-.05*x));
  const omitted=(f,x,y)=>f.mask.some(([l,t,w,h])=>x>=l && y>=t && x<l+w && y<t+h);
  paint([flat,tilted,...near]);
  assert.equal(fills.length,9);
  assert.equal(stack.length,0);
  assert.ok(fills.every(f=>f.alpha===.42));
  for(let y=0;y<64;y++)for(let x=0;x<64;x++){
    if(Math.abs(x+.5-32)>(64-y-.5)/2)continue;
    const skips=fills.map((f,i)=>omitted(f,x,y)?i:-1).filter(i=>i>=0);
    assert.deepEqual(skips,[x<32?1:0]);
  }
  // Adjacent identical ink paints once. A faint pin still contributes a fill.
  paint([flat,tilted,...near.slice(1)]);
  assert.equal(fills.length,8);
  assert.ok(fills.every(f=>!f.mask.length));
  paint([flat,face(7,12),...near]);
  assert.equal(fills.length,8);
  assert.ok(fills.every(f=>!f.mask.length));
  paint([{...flat,opacityScale:.05},tilted,...near]);
  assert.equal(fills.length,9);
  assert.ok(fills.some(f=>f.alpha===.42*.05));
  assert.deepEqual(fills.map(f=>omitted(f,32,24)),[true,false,...near.map(()=>false)]);
  paint([flat,face(9,12),...near]);
  assert.deepEqual(fills.map(f=>omitted(f,32,24)),[true,false,...near.map(()=>false)]);
});

test('a held shot reuses coverage memory but never keeps the previous walls or their depth',()=>{
  const c=camera([0,0,0]);c.rotation.set(0,0,0);c.updateMatrixWorld();
  const sheets=Array.from({length:10},(_,i)=>({
    x:0,y:0,z:-3-i*.16,w:1.5,h:1.5,d:.005,color:i%2?0x35c9df:0xe93f75
  }));
  const {canvas}=recorder(),model={},calls=[];
  const lens={cameraBasis:cameraBasis(c),primary,cabinetHologram(root){calls.push(root);return {parts:[]};}};
  function draw(walls,time,view=viewport){
    calls.length=0;
    return ObservationMap.draw(canvas,{...lens,solids:[
      {x:0,y:0,z:-8,w:.12,h:.12,d:.05,model},...walls
    ]},{time,viewport:view,unitsPerMetre:1,cinematic:true,hidePortrait:true});
  }
  function inventory(){
    const arrays=[];
    ObservationMap.allocations([canvas],{image(){},survey(){},buffer(key,b){
      assert.equal(key,'minimap');arrays.push(b);
    }});
    return arrays;
  }
  assert.ok(draw(sheets,0).skippedModels>0);
  assert.deepEqual(calls,[]);
  const initial=inventory();
  assert.equal(initial.length,3);
  assert.equal(initial.reduce((n,b)=>n+b.byteLength,0),13*(viewport.width/4)*(viewport.height/4));
  draw(sheets.slice(0,1),110);
  assert.deepEqual(calls,[model]);
  assert.ok(inventory().every((b,i)=>b===initial[i]));
  assert.ok(draw(sheets,220).skippedModels>0);
  assert.deepEqual(calls,[]);
  draw([],330,{width:320,height:360});
  assert.deepEqual(calls,[model]);
  assert.ok(inventory().every(b=>!initial.includes(b)));
  ObservationMap.hide(canvas);
  assert.deepEqual(inventory(),[]);
  ObservationMap.draw(canvas,lens,{viewport,time:440,unitsPerMetre:1,compact:true,
    selection:{localReach:384,revision:1,geometry:[]}});
  assert.equal(canvas.hidden,false);
  assert.deepEqual(inventory(),[]);
});

test('an expensive moving panel reduces its raster, keeps projection current and restores full detail at rest',t=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'performance');
  let elapsed=0,reads=0;
  Object.defineProperty(globalThis,'performance',{configurable:true,value:{now:()=>elapsed}});
  t.after(()=>Object.defineProperty(globalThis,'performance',previous));
  const c=camera(),r=recorder(),snap={primary,cameraBasis:cameraBasis(c)};
  function draw(time,x,projection=false){
    c.position.x=x;c.updateMatrixWorld();snap.cameraBasis=cameraBasis(c);
    return ObservationMap.draw(r.canvas,snap,{viewport,time,projection,hidePortrait:true,readSolids(){
      reads++;elapsed+=18;return [];
    }});
  }
  draw(0,0);draw(16,1);
  assert.equal(reads,1);
  draw(60,5);assert.equal(r.canvas.width,480);
  draw(120,10);assert.equal(r.canvas.width,320);
  draw(135,11,true);draw(150,12,true);assert.equal(reads,5);
  draw(260,12,true);assert.equal(r.canvas.width,640);
});

test('a held cinematic keeps full resolution across actor motion and cuts, while a moving lens still adapts',t=>{
  let elapsed=0,reads=0;
  t.mock.method(performance,'now',()=>elapsed);
  const c=camera(),r=recorder();
  function frame(time,eye){
    c.position.x=eye;c.updateMatrixWorld();
    ObservationMap.draw(r.canvas,{primary:{...primary,x:time/100},cameraBasis:cameraBasis(c)},{
      viewport:{width:1280,height:720},time,projection:true,cinematic:true,hidePortrait:true,
      readSolids(){reads++;elapsed+=18;return [];}
    });
    return r.canvas.width;
  }
  for(const time of [0,20,85,100,200])assert.equal(frame(time,0),640);
  assert.equal(reads,3);
  assert.equal(frame(210,420),640);
  assert.equal(frame(230,421),480);
  assert.equal(frame(250,422),320);
  assert.equal(frame(360,422),640);
  assert.equal(frame(470,422),640);
});

test('small yaw, pitch and bank repaint the second view at the current world angle after an expensive frame',t=>{
  let elapsed=0;
  t.mock.method(performance,'now',()=>elapsed);
  const c=camera(),r=recorder(),marker=body.clone().add(new T.Vector3(54,20,0));
  const solid={x:marker.x/unit,y:marker.y/unit,z:marker.z/unit,w:1,h:1,d:1,round:true};
  for(const [index,axis] of ['none','Y','X','Z'].entries()){
    if(index)c['rotate'+axis](Math.PI/180);
    c.updateMatrixWorld();
    ObservationMap.draw(r.canvas,{primary,cameraBasis:cameraBasis(c)},{
      viewport,time:index*12,hidePortrait:true,readSolids(){elapsed+=18;return [solid];}
    });
    const point=marker.clone().project(c),[x,y]=r.discs[0];
    const error=Math.hypot(viewport.width*(x/r.canvas.width-(1+point.x)/2),
      viewport.height*(y/r.canvas.height-(1-point.y)/2));
    assert.ok(error<1e-6,axis+' turn missed by '+error+' display pixels');
  }
});

test('depth order, drift, streaming and stationary raster reuse stay independent of normal field visibility',()=>{
  const c=camera([0,40,200]);const b=cameraBasis(c),r=recorder();
  const near={x:0,y:0,z:0,w:1,h:1,d:1,color:0xff0102};
  const far={...near,z:-4,color:0x0102ff};
  const snap={cameraBasis:b,primary};let reads=0;
  const terrain=[],terrainPreview=[];
  const opts={viewport,hidePortrait:true,terrain,terrainPreview,readSolids:()=>{reads++;return [near,far];}};
  ObservationMap.draw(r.canvas,snap,{...opts,time:0});
  assert.ok(r.fills.length>=2);
  const colors=r.fills.map(f=>f.color);assert.notEqual(colors[0],colors.at(-1));
  ObservationMap.draw(r.canvas,snap,{...opts,time:16});assert.equal(reads,1);
  ObservationMap.draw(r.canvas,snap,{...opts,time:110});assert.equal(reads,2);
  const plate={minX:-40,maxX:40,minZ:-40,maxZ:40,thickness:4,color:0xa08020,floor:0,drifting:true};
  terrain.push(plate);
  ObservationMap.draw(r.canvas,snap,{...opts,time:113});assert.equal(reads,3);
  const before=JSON.stringify(r.fills);plate.minX+=20;plate.maxX+=20;
  ObservationMap.draw(r.canvas,snap,{...opts,time:220});assert.notEqual(JSON.stringify(r.fills),before);
  ObservationMap.draw(r.canvas,snap,{...opts,terrain:[],time:222});assert.equal(reads,5);
});

test('a courtyard palette change repaints cached plate geometry through the holographic tint',()=>{
  const c=camera([0,40,200]),r=recorder();
  const snap={cameraBasis:cameraBasis(c),primary};
  const slab={minX:-40,maxX:40,minZ:-40,maxZ:40,floor:0,thickness:4,color:0x806230};
  const options={viewport,hidePortrait:true,terrain:[slab]};
  ObservationMap.draw(r.canvas,snap,{...options,time:0});
  const original=r.fills.map(face=>face.color);
  assert.ok(original.length);
  const terrainColor=()=>0x00ffff;
  ObservationMap.draw(r.canvas,snap,{...options,terrainColor,time:1});
  assert.deepEqual(new Set(r.fills.map(face=>face.color)),new Set(['rgb(25,240,236)']));
  ObservationMap.draw(r.canvas,snap,{...options,time:2});
  assert.deepEqual(r.fills.map(face=>face.color),original);
});

test('entry and first movement keep World only until the player opens the compact view',()=>{
  ObservationMap.reset();assert.equal(ObservationMap.mode,'cinematic');
  assert.equal(ObservationMap.moved(),true);assert.equal(ObservationMap.mode,'cinematic');
  assert.equal(ObservationMap.moved(),false);assert.equal(ObservationMap.mode,'cinematic');
  ObservationMap.cycle();assert.equal(ObservationMap.mode,'second');
  assert.equal(ObservationMap.moved(),false);assert.equal(ObservationMap.mode,'second');
  ObservationMap.cycle();assert.equal(ObservationMap.mode,'projection');
  ObservationMap.cycle();assert.equal(ObservationMap.mode,'cinematic');
  assert.equal(ObservationMap.moved(),false);assert.equal(ObservationMap.mode,'cinematic');
  for(let i=0;i<ObservationMap.layers.length;i++){
    assert.equal(ObservationMap.visibility,i);ObservationMap.cycleVisibility();
  }
  assert.equal(ObservationMap.visibility,0);
  assert.ok(ObservationMap.layers.some(v=>v.normal===0 && v.hologram===1));
  assert.ok(ObservationMap.layers.some(v=>v.hologram===0 && v.normal===1));
  ObservationMap.reset();
});

test('the compact camera uses flat discs, a capped raster and an immediate sample when the lens turns',()=>{
  const c=camera(),r=recorder(),sphere=new T.Mesh(new T.SphereGeometry(12,24,16),new T.MeshBasicMaterial());
  const solid={...primary,w:1,h:1,d:1,model:sphere,color:arcadeColors.orange};
  let samples=0;
  const snap={primary,cameraBasis:cameraBasis(c),cabinetHologram(){assert.fail('sphere submitted as polygons');}};
  const options={viewport:{width:200,height:72},compact:true,palette:arcadeColors,actorColor:arcadeColors.cyan,
    readSolids(){samples++;return [solid];}};
  ObservationMap.draw(r.canvas,snap,{...options,time:0});
  assert.deepEqual([r.canvas.width,r.canvas.height],[128,46]);
  assert.equal(r.discs.length,2);assert.equal(r.images.length,0);
  assert.deepEqual(new Set(r.fills.map(f=>f.color)),new Set(['#ff8000','#00ffff']));
  const firstX=r.discs[0][0];
  c.rotateY(.02);c.updateMatrixWorld();snap.cameraBasis=cameraBasis(c);
  for(let t=10;t<100;t+=10)ObservationMap.draw(r.canvas,snap,{...options,time:t});
  assert.equal(samples,2,'one new bearing and eight held frames');
  assert.notEqual(r.discs[0][0],firstX);
  ObservationMap.draw(r.canvas,snap,{...options,time:100});
  assert.equal(samples,2);
  const original=r.discs[0].slice();
  ObservationMap.draw(r.canvas,snap,{...options,time:101,scale:.55});
  assert.deepEqual(r.discs[0],original,'a legacy pane scale cannot change the projected disk');
  ObservationMap.draw(r.canvas,snap,{...options,time:110});
  assert.equal(samples,3,'the unchanged scene keeps its 100 ms interval');
  sphere.geometry.dispose();sphere.material.dispose();
});

test('minimaps can be added, independently configured and removed',()=>{
  assert.deepEqual(ObservationMap.panes,[1]);
  assert.equal(ObservationMap.addPane(),true);
  assert.deepEqual(ObservationMap.panes,[1,1]);
  assert.deepEqual(ObservationMap.paneSizes,['small','small']);
  assert.equal(ObservationMap.setPaneSize(1,'large'),true);
  assert.deepEqual(ObservationMap.paneSizes,['small','large']);
  assert.deepEqual(ObservationMap.panes,[1,1]);
  assert.equal(ObservationMap.size,'large');
  assert.equal(ObservationMap.removePane(1),true);
  assert.deepEqual(ObservationMap.panes,[1]);
  assert.deepEqual(ObservationMap.paneSizes,['small']);
  assert.equal(ObservationMap.size,'small');
  assert.equal(ObservationMap.removePane(0),false);
});

test('compact maps use the track deck across batched rail bounds and keep streamed replacements current',()=>{
  const r=recorder(),copy=recorder(),snap={primary,cameraBasis:cameraBasis(camera())};
  const p={id:'track',corners:[[-20,-30],[20,-30],[20,30],[-20,30]],minX:-20,maxX:20,minZ:-30,maxZ:30,
    nookTrack:{from:[0,0,0],to:[0,0,60],ink:arcadeColors.blue},thickness:4};
  const terrain=[p],batch={...primary,w:400,h:400,d:400,model:{userData:{nookTrackCell:true}}};
  const options={compact:true,palette:arcadeColors,viewport:{width:128,height:64},hidePortrait:true,terrain,
    readSolids(bounds,filter){assert.equal(bounds,undefined);assert.equal(filter.hasTrack,true);
      assert.ok(filter.physicalPlates.has(terrain[0].id));return [batch];}};
  ObservationMap.draw(r.canvas,snap,{...options,time:0});
  assert.deepEqual(new Set(r.fills.map(f=>f.color)),new Set(['#0000ff']));
  ObservationMap.copyFrame(copy.canvas,r.canvas);ObservationMap.copyFrame(copy.canvas,r.canvas);
  assert.equal(copy.images.length,1);
  terrain[0]={...p,id:'replacement',nookTrack:{...p.nookTrack,ink:arcadeColors.red}};
  ObservationMap.draw(r.canvas,snap,{...options,time:100});
  assert.deepEqual(new Set(r.fills.map(f=>f.color)),new Set(['#ff0000']));
  ObservationMap.copyFrame(copy.canvas,r.canvas);
  assert.equal(copy.images.length,1); // The old pixels were cleared before the new sample.
  assert.equal(copy.images[0][0],r.canvas);
});

test('compact pin panes keep the optical frame and nearby terrain independent of legacy magnification',()=>{
  const c=new T.PerspectiveCamera(46,16/9,1,1000);
  c.position.copy(body).add(new T.Vector3(14,58,312));
  c.updateMatrixWorld();
  const view=cameraBasis(c),original=structuredClone(view);
  const snapshot={primary,cameraBasis:view};
  // One local vertical triangle at exactly the avatar depth.
  const points=[[12,0],[20,0],[16,6]].map(([x,y])=>({x:body.x+x,y:body.y+y,z:body.z}));
  const options={viewport:{width:144,height:153},compact:true};
  let ref,initial;
  for(const scale of [1,.55,1.75]){
    const r=recorder(),q=recorder();
    ObservationMap.draw(r.canvas,snapshot,{...options,scale});
    const [x,y,rx,ry]=r.discs[0];
    assert.equal(rx,ry);
    if(!initial)initial=[x,y,rx];
    assert.ok(Math.abs(x-initial[0])<1e-7 && Math.abs(y-initial[1])<1e-7,'stationary zoom anchor');
    assert.ok(Math.abs(rx-initial[2])<1e-7);
    const projected=body.clone().project(c);
    assert.ok(Math.abs(x-(1+projected.x)*r.canvas.width/2)<1e-7);
    assert.ok(Math.abs(y-(1-projected.y)*r.canvas.height/2)<1e-7);
    const geometry=[{points,color:0xff0000,mesh:{},opacityScale:1,material:{opacity:1}}];
    ObservationMap.draw(q.canvas,snapshot,{...options,scale,selection:{revision:1,geometry}});
    const edge=q.fills[0].faces[0][0];
    const d=[(edge[0]-x)/rx,(edge[1]-y)/ry];
    if(!ref)ref=d;
    assert.ok(Math.abs(d[0]-ref[0])<1e-7 && Math.abs(d[1]-ref[1])<1e-7);
  }
  assert.deepEqual(view,original);
});

test('the close pin map preserves the complete 16-unit disk and the near camera stop',()=>{
  const c=new T.PerspectiveCamera(46,16/9,1,1000);
  c.position.copy(body).add(new T.Vector3(0,18.17504,24.236));
  c.updateMatrixWorld();
  const view=cameraBasis(c);
  view.secondEye={x:body.x,y:body.y+26.5,z:body.z+117};
  const snapshot={primary,cameraBasis:view},before=structuredClone(snapshot);
  for(const viewport of [{width:144,height:72},{width:144,height:103},{width:169,height:84},{width:169,height:206},{width:144,height:215},{width:120,height:215}]){
    const r=recorder();
    ObservationMap.draw(r.canvas,snapshot,{viewport,compact:true,scale:1.75});
    const [x,y,rx,ry]=r.discs[0];
    const expected=r.canvas.height*.5*view.projection.y*16/117;
    assert.ok(Math.abs(rx-expected)<1e-8&&Math.abs(ry-expected)<1e-8);
    assert.ok(Math.abs(x-r.canvas.width/2)<1e-8);
    assert.ok(Math.abs(y-r.canvas.height*.5*(1+view.projection.y*26.5/117))<1e-8);
    assert.ok(x-rx>=-1e-8&&y-ry>=-1e-8&&x+rx<=r.canvas.width+1e-8&&y+ry<=r.canvas.height+1e-8,
      'disk stays inside the pin map at '+viewport.width+'x'+viewport.height);
  }
  assert.deepEqual(snapshot,before);
});

test('the compact hologram preserves the live elevated frame and refits within a resize tick',()=>{
  const c=camera([body.x,body.y+55,body.z+312]);
  c.lookAt(new T.Vector3(body.x,body.y+55,body.z));
  c.updateMatrixWorld();
  const snapshot={cameraBasis:cameraBasis(c),primary};
  const r=recorder();
  const points=[[-24,0,0],[24,0,0],[0,0,72]].map(([x,y,z])=>({x:body.x+x,y:body.y+y,z:body.z+z}));
  const geometry=[{points,color:0x00ff00,mesh:{},opacityScale:1,material:{opacity:1}}];
  const map={selection:{revision:1,localReach:384,geometry},compact:true,time:10,viewport:{width:180,height:215}};
  ObservationMap.draw(r.canvas,snapshot,map);
  const [a,b,d]=r.fills[0].faces[0];
  assert.ok(Math.abs(b[0]-a[0])<31);
  assert.ok(Math.max(...[a,b,d].map(p=>p[1]))-Math.min(...[a,b,d].map(p=>p[1]))>5);
  assert.deepEqual([r.canvas.width,r.canvas.height],[180,215]);
  const expected=points.map(p=>new T.Vector3(p.x,p.y,p.z).project(c))
    .map(v=>[(1+v.x)*r.canvas.width/2,(1-v.y)*r.canvas.height/2]);
  for(const [x,y] of [a,b,d])assert.ok(expected.some(([u,v])=>Math.abs(x-u)<1e-7 && Math.abs(y-v)<1e-7));
  ObservationMap.draw(r.canvas,snapshot,{...map,time:11,viewport:{width:144,height:153}});
  assert.deepEqual([r.canvas.width,r.canvas.height],[144,153]);
  ObservationMap.draw(r.canvas,snapshot,{...map,time:12});
  assert.deepEqual([r.canvas.width,r.canvas.height],[180,215]);
  assert.deepEqual(r.fills[0].faces[0],[a,b,d]);
});
