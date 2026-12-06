import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createBlindSpotProjector} from '../plate/blind-spot-projector.js';
import {cameraBasis} from '../plate/plate-camera.js';
import {createPlateFields} from '../plate/plate-fields.js';
import {createVisionVolume} from '../plate/vision-volume.js';
import {createWorldTerrain} from '../plate/world-terrain.js';
import {placeDevice} from '../plate/arcade-court.js';
import {cabinetBodies,mountCabinetBody} from '../plate/cabinet-shell.js';
import {buildTeleportPads} from '../plate/zero-pad-mesh.js';
import {worldToPlate} from '../plate/world-coordinates.js';
import {fisheyePoint,unfisheyePoint} from '../plate/world-fisheye.js';
import '../plate/observation-map.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js'),unit=29;
function recorder(){
  const calls=[];
  function context(layer){
    const ctx={measureText:()=>({width:80})};
    for(const name of ['setTransform','clearRect','beginPath','moveTo','lineTo','closePath','fill','stroke',
      'save','restore','clip','drawImage','strokeRect','fillRect','rect','strokeText','fillText']){
      ctx[name]=(...args)=>calls.push([layer,name,ctx.fillStyle,ctx.strokeStyle,ctx.lineWidth,ctx.globalAlpha,
        ...(name==='drawImage'?args.slice(1):args)]);
    }
    return ctx;
  }
  const ctx=context('frame');
  return {calls,canvas:{style:{},dataset:{},getContext:()=>ctx,ownerDocument:{
    createElement:()=>{const paint=context('terrain');return {getContext:()=>paint};},
    defaultView:{devicePixelRatio:1,matchMedia:()=>({matches:false})}
  }}};
}

test('the survey bends a peripheral line and its marker together and flattens at both zoom limits',()=>{
  const camera=new T.PerspectiveCamera(46,720/540,1,24000);
  camera.position.set(0,160,-350);camera.lookAt(0,16,0);camera.updateMatrixWorld();
  const projector=createBlindSpotProjector(T,new T.Scene());
  function worldAt(x,y){
    const p=new T.Vector3(x,y,.99).unproject(camera).multiplyScalar(1/unit);
    return {x:p.x,y:p.y,z:p.z};
  }
  const vertices=[worldAt(.90,-.9),worldAt(.90,.9)];
  const wire=worldAt(.90,0);
  const snapshot={primary:{x:0,y:0,z:0,yaw:0},projector,cameraBasis:cameraBasis(camera),
    solids:[{...wire,w:4,h:8,d:4,model:{}}],secondary:wire,
    cabinetHologram:()=>({parts:[{vertices,indices:[0,1],step:2,material:{side:2},mesh:{userData:{}},paint:['#1a222c']}]})};
  function survey(options,marker=wire){
    const {canvas,calls}=recorder();
    const placement=ObservationMap.draw(canvas,{...snapshot,secondary:marker},{view:'follow',zoom:1,
      projectLens:fisheyePoint,viewport:{width:720,height:540},...options});
    const end=calls.findIndex(c=>c[0]==='terrain' && c[1]==='stroke' && c[3]==='#1a222c');
    const start=calls.findLastIndex((c,i)=>i<end && c[1]==='beginPath');
    const line=calls.slice(start,end).filter(c=>['lineTo','moveTo'].includes(c[1])).map(c=>c.slice(-2));
    const dot=calls.findLast(c=>c[0]==='terrain' && c[1]==='fillRect');
    return {placement,line,marker:dot && [dot.at(-4)+dot.at(-2)/2,dot.at(-3)+dot.at(-1)/2]};
  }
  const flat=survey({fisheye:0}),edges=survey({});
  assert.equal(edges.placement.fisheye,.22);
  assert.deepEqual(flat.placement.frame,edges.placement.frame,'the grip stays registered');
  assert.equal(flat.line.length,2);
  assert.ok(edges.line.length>2 && Math.max(...edges.line.map(p=>p[0]))-Math.min(...edges.line.map(p=>p[0]))>.1);
  assert.ok(edges.marker[0]>flat.marker[0]+.1);
  const middle=worldAt(.40,.15);
  assert.deepEqual(survey({},middle).marker,survey({fisheye:0},middle).marker);
  assert.ok(survey({fisheye:1},middle).marker[0]>survey({},middle).marker[0]+.1);
  const halfway=survey({zoom:.5}).placement.fisheye;
  assert.ok(halfway>0 && halfway<.22);
  assert.equal(survey({zoom:.001}).placement.fisheye,0);
  assert.equal(survey({magnification:.00001}).placement.fisheye,0);
});

test('the survey resamples the finished edge pixels once and copies the center including alpha',()=>{
  const camera=new T.PerspectiveCamera(46,720/540,1,24000);
  camera.position.set(0,160,-350);camera.lookAt(0,16,0);camera.updateMatrixWorld();
  const frame={primary:{x:0,y:0,z:0,yaw:0},projector:createBlindSpotProjector(T,new T.Scene()),cameraBasis:cameraBasis(camera)};
  const {canvas}=recorder(),create=canvas.ownerDocument.createElement;
  let reads=0,src,out;
  canvas.ownerDocument.createElement=()=>{
    const layer=create(),ctx=layer.getContext();
    ctx.createImageData=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)});
    ctx.getImageData=(_x,_y,w,h)=>{
      reads++;src=ctx.createImageData(w,h);
      for(let i=0;i<src.data.length;i++)src.data[i]=i*17%251;
      return src;
    };
    ctx.putImageData=image=>{out=image;};
    return layer;
  };
  const opts={view:'follow',projectLens:fisheyePoint,unprojectLens:unfisheyePoint,viewport:{width:720,height:540}};
  ObservationMap.draw(canvas,frame,{...opts,zoom:1});
  assert.equal(reads,1);
  let changed=0;
  for(let y=0;y<src.height;y++)for(let x=0;x<src.width;x++){
    const i=4*(y*src.width+x);
    if(Math.abs(x/src.width-.5)<.18 && Math.abs(y/src.height-.5)<.18)
      assert.deepEqual(out.data.subarray(i,i+4),src.data.subarray(i,i+4));
    if(out.data[i]!==src.data[i])changed++;
  }
  assert.ok(changed>20);
  ObservationMap.draw(canvas,frame,{...opts,zoom:.001});
  ObservationMap.draw(canvas,frame,{...opts,zoom:1,fisheye:0});
  assert.equal(reads,1,'flat views use the original unfiltered pixels');
});

test('all teleport pads, including the final four pips, survive the map detail budget',()=>{
  const map={telepads:[...Array(20).fill(4),3,3,4].map(group=>({group,position:[4,-12]}))};
  const camera=new T.PerspectiveCamera(46,720/540,1,24000);
  camera.position.set(0,215,-350);camera.lookAt(0,16,0);camera.updateMatrixWorld();
  const actor={x:0,y:0,z:0,facing:1};
  const opts={view:'follow',zoom:.25,overviewProgress:0,viewport:{width:720,height:540}};
  const detail=ObservationMap.detail;
  try{
    ObservationMap.setDetail('low');
    for(const batchPips of [false,true]){
      const scene=new T.Scene(),stage=new T.Group();
      stage.position.z=-52;scene.add(stage);
      buildTeleportPads(T,stage,r=>r,map,{batchPips});
      const fields=createPlateFields(T,{capabilities:{maxTextureSize:256}},scene,stage,[]);
      try{
        fields.indexStage();fields.update(actor,0,camera);
        const {canvas}=recorder(),result=ObservationMap.draw(canvas,fields.mapSnapshot(),opts);
        // 23 bases at 32 triangles, plus 90 pips at 12 triangles.
        assert.equal(result.modelPrimitives,1816);
      }finally{fields.dispose();}
    }
  }finally{ObservationMap.setDetail(detail);}
});

test('the map survey preserves exhaustive paint order through drift, pan and magnification',()=>{
  const authored=createWorldTerrain(worldToPlate);
  const plate=(id,minX,maxX,minZ,maxZ,extra={})=>({id,minX,maxX,minZ,maxZ,floor:430,thickness:15,...extra});
  const drift=plate('drifter',80000,80290,300,400,{drifting:true,color:0xe81220});
  const geometry=[
    plate('long-crossing',-80000,210000,252,263,{gradeX:12}),
    // Identical centers exercise stable translucent order across the low-detail budget.
    ...Array.from({length:165},(_,i)=>plate('tie-'+i,554,646,250,270,{color:0x010101*i})),
    ...authored,drift,plate('board',540,650,260,273,{region:'spiral-boards'})
  ];
  // Any drifting plate can leave its build-time bounds. Marking every plate
  // as mobile forces a complete traversal through the normal draw entry.
  const exhaustive=geometry.map(p=>({...p,drifting:true}));
  const camera=new T.PerspectiveCamera(46,1);
  const projector=createBlindSpotProjector(T,new T.Scene());
  const primary={x:600/unit,y:-430/unit,z:320/unit,yaw:0};
  const frame={primary,projector,visionRadius:240,secondary:{x:20,y:-14,z:9},solids:[
    {plateId:'long-crossing',x:21,y:-14,z:9,w:3,h:1,d:1},
    {x:21,y:-14,z:9,w:3,h:1,d:1,selected:true}]};
  const accelerated=recorder(),reference=recorder();
  const cases=[['follow',1,0,1,null],['follow',1,0,2,0],['follow',1,Math.PI*.57,.5,1],
    ['follow',.025,Math.PI*1.2,1,null],['free',1,Math.PI,1,.5]];
  for(const [i,[view,zoom,yaw,magnification,pan]] of cases.entries()){
    if(i===2){
      for(const moved of [drift,exhaustive.at(-2)]){
        moved.minX=550;moved.maxX=840;moved.minZ=240;moved.maxZ=340;
      }
    }
    primary.yaw=yaw;
    const x=primary.x*unit,y=primary.y*unit,z=primary.z*unit,distance=zoom<1?18000:500;
    camera.position.set(x,y+distance*.7,z+distance);camera.lookAt(x,y,z);camera.updateMatrixWorld();
    frame.cameraBasis=cameraBasis(camera);
    const options={view,zoom,magnification,pan,freeCamera:view==='free',time:i*200,viewport:{width:720,height:720}};
    for(const [result,terrain] of [[reference,exhaustive],[accelerated,geometry]]){
      result.calls.length=0;
      globalThis.ObservationMap.draw(result.canvas,frame,{...options,terrain});
    }
    const stats=globalThis.ObservationMap.placement(accelerated.canvas);
    assert.ok(stats,`map disappeared in case ${i}`);
    assert.equal(globalThis.ObservationMap.placement(reference.canvas).plateTests,geometry.length);
    assert.ok(accelerated.calls.length>20);
    assert.deepEqual(accelerated.calls,reference.calls,`paint changed in case ${i}`);
    if(view==='follow' && zoom===1)assert.ok(stats.plateTests+stats.branchTests<geometry.length/2);
  }
});

test('first visible survey uses the local terrain immediately and picks up a streamed replacement on the next callback',()=>{
  const camera=new T.PerspectiveCamera(46,1),projector=createBlindSpotProjector(T,new T.Scene());
  const primary={x:0,y:0,z:0,yaw:0};
  camera.position.set(0,110,-310);camera.lookAt(0,0,0);camera.updateMatrixWorld();
  const frame={primary,projector,cameraBasis:cameraBasis(camera)};
  const {canvas,calls}=recorder();
  const inks=[];
  const terrainPaint=projector.terrainPaint;
  projector.terrainPaint=p=>{inks.push(p.id);return terrainPaint(p);};
  const slab=(id,x)=>({id,minX:x,maxX:x+29,minZ:-80,maxZ:-50,floor:0,thickness:8,color:0xa67644});
  const terrain=[slab('at-spawn',-14),...Array.from({length:400},(_,i)=>slab('away-'+i,90000+100*i))];
  const opts={view:'follow',zoom:1,viewport:{width:720,height:720},time:0,terrain};
  ObservationMap.draw(canvas,frame,opts);
  assert.equal(canvas.hidden,false);
  assert.deepEqual(inks,['at-spawn']);
  assert.ok(calls.some(c=>c[0]==='terrain' && c[1]==='fill'));
  calls.length=0;
  ObservationMap.draw(canvas,frame,{...opts,time:8});
  assert.equal(calls.length,0,'unchanged stationary survey reuses the raster');
  ObservationMap.draw(canvas,frame,{...opts,time:9,terrain:[slab('new-deck',-14)]});
  assert.deepEqual(inks,['at-spawn','new-deck']);
  assert.ok(calls.some(c=>c[0]==='terrain' && c[1]==='fill'));
});

test('the wide survey draws a mitered nook deck along its graded centreline with the route accent',()=>{
  const camera=new T.PerspectiveCamera(46,1),projector=createBlindSpotProjector(T,new T.Scene());
  camera.position.set(0,12600,18000);camera.lookAt(0,0,0);camera.updateMatrixWorld();
  const frame={primary:{x:0,y:0,z:0,yaw:0},visionRadius:240,projector,cameraBasis:cameraBasis(camera)};
  const {canvas,calls}=recorder();
  // Nook end elevations own a mitered deck, including when the rectangular
  // grade used by older terrain would place the entire model outside the lens.
  const terrain=[{id:'twist',color:0x4c3970,region:'nook-track',floor:400000,thickness:8,
    minX:-600,maxX:700,minZ:-80,maxZ:80,corners:[[-600,40],[650,80],[700,-70],[-570,-80]],
    nookTrack:{from:[-585,0,-20],to:[675,110,5],ink:0xf28556}}];
  ObservationMap.draw(canvas,frame,{view:'follow',zoom:.025,magnification:.01,viewport:{width:720,height:720},terrain,time:0});
  assert.equal(calls.filter(c=>c[0]==='terrain' && c[1]==='stroke' && c[3]==='#f28556').length,1);
});

test('skipped map paints avoid enumerating Three solids and ordinary snapshots remain immediate',()=>{
  const scene=new T.Scene(),stage=new T.Group(),camera=new T.PerspectiveCamera(46,1,1,4000);
  const geometry=new T.BoxGeometry(4,6,8),material=new T.MeshBasicMaterial();
  for(let i=0;i<8;i++){
    const obj=new T.Mesh(geometry,material);
    obj.position.set(i*3,16,35+i*2);stage.add(obj);
  }
  scene.add(stage);
  camera.position.set(0,350,500);camera.lookAt(0,16,0);camera.updateMatrixWorld();
  const fields=createPlateFields(T,{capabilities:{maxTextureSize:256}},scene,stage,[]);
  const actor={x:0,y:0,z:0,facing:1,lookX:0,lookZ:1};
  try{
    fields.indexStage();fields.update(actor,0,camera);
    const frozen=fields.mapSnapshot(),firstX=frozen.solids[0].x;
    assert.equal(frozen.solids.length,8);
    let records=0;
    for(const obj of stage.children)Object.defineProperty(obj.userData,'staticGround',{get(){records++;return false;}});
    for(const [view,zoom] of [['first',5],['follow',1]]){
      let eagerReads=0,lazyReads=0;
      const eager=recorder(),lazy=recorder();
      for(let frame=0;frame<12;frame++){
        const options={view,zoom,time:frame*10,viewport:{width:720,height:720}};
        records=0;
        globalThis.ObservationMap.draw(eager.canvas,fields.mapSnapshot(),options);
        eagerReads+=records;records=0;
        globalThis.ObservationMap.draw(lazy.canvas,fields.mapFrame(),{...options,readSolids:()=>fields.mapSolids()});
        lazyReads+=records;
        assert.deepEqual(lazy.calls,eager.calls);
        eager.calls.length=0;lazy.calls.length=0;
      }
      assert.equal(eagerReads,12*8);
      assert.equal(lazyReads,view==='first'?0:2*8);
    }
    stage.children[0].position.x+=29;stage.updateMatrixWorld(true);
    fields.update(actor,1,camera);
    assert.equal(frozen.solids[0].x,firstX);
    assert.equal(fields.mapSolids()[0].x,firstX+1);
  }finally{fields.dispose();geometry.dispose();material.dispose();}
});

test('each authored mesh vertex matches the main camera perspective through pitch, bank and orbit',()=>{
  const scene=new T.Scene(),stage=new T.Group(),camera=new T.PerspectiveCamera(46,720/540,1,24000);
  const vertices=new Float32Array([-15,0,0,11,8,2,-10,5,-3]);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(vertices,3));
  const material=new T.MeshBasicMaterial({color:0xff0000,side:T.DoubleSide});
  const prop=new T.Mesh(geometry,material);
  prop.rotation.set(.12,-.42,.19);prop.scale.set(1.3,.85,1.2);prop.position.set(4,13,-52);
  prop.userData.plateId='floor';
  scene.add(stage);stage.add(prop);
  const remote=prop.clone();remote.position.x+=400000;remote.userData.plateId='remote';stage.add(remote);
  const fields=createPlateFields(T,{capabilities:{maxTextureSize:256}},scene,stage,[]);
  const actor={x:0,y:0,z:0,facing:1};
  const opts={view:'follow',zoom:.25,overviewProgress:0,viewport:{width:720,height:540}};
  const floor={id:'floor',minX:-290,maxX:290,minZ:-290,maxZ:290,floor:0,thickness:10};
  try{
    fields.indexStage(null,new Set([remote]));
    for(const detail of ['low','medium','full']){
      ObservationMap.setDetail(detail);
      for(const [yaw,pitch,roll,orbit] of [[0,0,0,0],[.2,-.45,.6,.3],[-.15,.47,-.62,-.58],[0,.3,Math.PI,.85]]){
        Object.assign(actor,{lookX:Math.sin(yaw),lookZ:Math.cos(yaw),lookPitch:pitch,lookRoll:roll});
        camera.position.set(200*Math.sin(orbit),215,-350*Math.cos(orbit));
        camera.lookAt(0,16,0);camera.rotateZ(.23);
        camera.zoom=1.24;camera.setViewOffset(960,720,106,45,720,540);camera.updateMatrixWorld();
        fields.update(actor,0,camera);
        const {canvas,calls}=recorder();
        const reference=recorder();
        ObservationMap.draw(reference.canvas,fields.mapSnapshot(),{...opts,terrain:[floor]});
        ObservationMap.draw(canvas,fields.mapFrame(),{...opts,terrain:[floor],readSolids:bounds=>{
          const solids=fields.mapSolids(undefined,bounds);
          assert.ok(solids.some(s=>s.model===prop));
          return solids;
        }});
        assert.deepEqual(calls,reference.calls,'bounded survey preserves every fill, vertex and pose');
        const index=calls.findIndex(c=>c[0]==='terrain' && c[1]==='fill' && c[2]==='#ff0000');
        assert.ok(index>=0,detail+' '+[yaw,pitch,roll,orbit]);
        const shape=calls.slice(calls.findLastIndex((c,j)=>j<index && c[1]==='beginPath')+1,index)
          .filter(c=>c[1]==='moveTo'||c[1]==='lineTo').map(c=>c.slice(-2));
        assert.equal(shape.length,3,'the triangle must never become a box face');
        const map=ObservationMap.placement(canvas);
        for(const [i,[x,y]] of shape.entries()){
          const v=new T.Vector3().fromBufferAttribute(geometry.attributes.position,i)
            .applyMatrix4(prop.matrixWorld).project(camera);
          const expectedX=map.imageX+v.x*360*map.imageScale;
          const expectedY=map.imageY-v.y*270*map.imageScale;
          assert.ok(Math.hypot(x-expectedX,y-expectedY)<1e-6);
        }
      }
    }
  }finally{ObservationMap.setDetail('medium');fields.dispose();geometry.dispose();material.dispose();}
});

test('a landmark below the blind line behind the avatar and a landmark past the world wall appear with independent look',()=>{
  const camera=new T.PerspectiveCamera(46,720/540,20,1000);
  camera.position.set(0,100,-350);camera.lookAt(0,16,0);camera.updateMatrixWorld();
  const actor={x:0,y:0,z:0,lookX:0,lookZ:1};
  const volume=createVisionVolume(T);volume.update(actor,{});
  const primary={x:0,y:16/unit,z:0,yaw:0},projector=createBlindSpotProjector(T,new T.Scene());
  const landmark=(x,y,z,r,color)=>({x:x/unit,y:y/unit,z:z/unit,w:r/unit,h:r/unit,d:r/unit,round:true,color});
  const solids=[landmark(0,-35,-65,8,'#010101'),landmark(220,0,21000,100,'#020202')];
  for(const s of solids)assert.equal(volume.contains(new T.Vector3(s.x*unit,s.y*unit,s.z*unit)),false);
  const snapshot={cameraBasis:cameraBasis(camera),primary,projector,solids,visionRadius:10};
  const options={view:'follow',zoom:.25,viewport:{width:720,height:540}};
  function paint(inspection,view='follow'){
    const {canvas,calls}=recorder();
    const frame=ObservationMap.draw(canvas,snapshot,{...options,view,freeCamera:view==='free',inspection});
    function landmarkAt(color){
      const end=calls.findIndex(c=>c[0]==='terrain'&&c[1]==='fill'&&c[2]===color);
      if(end<0)return null;
      const start=calls.findLastIndex((c,i)=>i<end&&c[1]==='beginPath');
      const verts=calls.slice(start,end).filter(c=>c[1]==='moveTo'||c[1]==='lineTo');
      return verts.reduce((a,c)=>[a[0]+c.at(-2)/verts.length,a[1]+c.at(-1)/verts.length],[0,0]);
    }
    return {frame,marks:solids.map(s=>landmarkAt(s.color))};
  }
  const linked=paint(null);
  for(const [i,s] of solids.entries()){
    const v=new T.Vector3(s.x*unit,s.y*unit,s.z*unit).project(camera);
    assert.ok(linked.marks[i],'hologram kept '+s.color);
    assert.ok(Math.abs(linked.marks[i][0]-(linked.frame.imageX+360*v.x*linked.frame.imageScale))<1e-6);
    assert.ok(Math.abs(linked.marks[i][1]-(linked.frame.imageY-270*v.y*linked.frame.imageScale))<1e-6);
  }
  const pose=structuredClone(snapshot.cameraBasis),before=structuredClone(primary);
  const independent=paint({yaw:Math.PI/2,pitch:0});
  assert.notDeepEqual(independent.marks,linked.marks);
  assert.deepEqual(snapshot.cameraBasis,pose);assert.deepEqual(primary,before);
  assert.deepEqual(paint(null).marks,linked.marks);
  camera.position.x+=48;camera.lookAt(0,16,0);camera.rotateZ(.17);camera.updateMatrixWorld(true);
  snapshot.cameraBasis=cameraBasis(camera);
  const cine=paint(null,'free');
  assert.ok(cine.marks[0]);
  const s=solids[0],at=new T.Vector3(s.x*unit,s.y*unit,s.z*unit).project(camera);
  assert.ok(Math.hypot(cine.marks[0][0]-cine.frame.imageX-360*at.x*cine.frame.imageScale,
    cine.marks[0][1]-cine.frame.imageY+270*at.y*cine.frame.imageScale)<1e-6);
  assert.deepEqual(primary,before);
});

test('the survey clips the authored Subgame Zero enclosure at the physical aperture',()=>{
  const w=960,h=540,device=placeDevice({id:'subgame-0',kind:'cabinet'});
  const scene=new T.Scene(),stage=new T.Group(),cabinet=new T.Group(),camera=new T.PerspectiveCamera(46,w/h,1,24000);
  scene.add(stage);stage.add(cabinet);cabinet.userData.cabinetId=device.id;
  cabinet.position.set(device.x,-device.y,device.z);cabinet.rotation.y=device.yaw;
  const resources=new Set();
  cabinet.selectCabinetBody=mountCabinetBody(cabinet,device,cabinetBodies(T,part=>{resources.add(part);return part;}));
  const actor={x:device.x,y:device.y,z:device.z+185,facing:1,lookX:0,lookZ:1};
  const eye=new T.Vector3(actor.x,16-actor.y,actor.z);
  camera.position.copy(eye).add(new T.Vector3(0,113,-325));camera.lookAt(eye);camera.updateMatrixWorld();
  const fields=createPlateFields(T,{capabilities:{maxTextureSize:512}},scene,stage,[]);
  try{
    fields.indexStage();fields.update(actor,0,camera,null,10000/unit);
    const {canvas,calls}=recorder();
    const display=canvas.getContext('2d'),fill=display.fill;
    const trimMask=[];
    display.fill=()=>{
      if(display.globalCompositeOperation==='destination-out'){
        const start=calls.findLastIndex(c=>c[0]==='frame' && c[1]==='beginPath');
        for(const c of calls.slice(start)){
          if(c[1]==='moveTo')trimMask.push([]);
          if(c[1]==='moveTo' || c[1]==='lineTo')trimMask.at(-1).push(c.slice(-2));
        }
      }
      fill();
    };
    ObservationMap.draw(canvas,fields.mapSnapshot(),{view:'follow',zoom:1,viewport:{width:w,height:h}});
    const placement=ObservationMap.placement(canvas),lip=Math.min(...placement.frame.map(p=>p[1]));
    const clip=calls.findIndex(c=>c[0]==='frame' && c[1]==='clip');
    const [left,top,width,height]=calls.slice(0,clip).findLast(c=>c[1]==='rect').slice(-4);
    const path=[[left,top],[left+width,top],[left+width,top+height],[left,top+height]];
    function inside(points,x,y){
      let inside=false;
      for(let i=0,j=points.length-1;i<points.length;j=i++){
        const [ax,ay]=points[j],[bx,by]=points[i];
        if((ay>y)!==(by>y) && x<ax+(bx-ax)*(y-ay)/(by-ay))inside=!inside;
      }
      return inside;
    }
    const pixels=calls.filter(c=>c[0]==='terrain' && (c[1]==='lineTo'||c[1]==='moveTo'))
      .map(c=>c.slice(-2)).filter(([x,y])=>inside(path,x,y));
    assert.ok(placement.frame.every(([x,y])=>x>=left-1e-8&&x<=left+width+1e-8&&y>=top-1e-8&&y<=top+height+1e-8));
    assert.ok(pixels.length>20 && pixels.some(([,y])=>y>lip+3));
    trimMask.length=0;
    // Approach the cabinet and pan its roof across the front rim.
    cabinet.position.z=actor.z-30;
    stage.updateMatrixWorld(true);fields.indexStage();fields.update(actor,1,camera,null,10000/unit);
    for(const pan of [0,.05,.1,.15,.2])ObservationMap.draw(canvas,fields.mapSnapshot(),{view:'follow',zoom:1,pan,viewport:{width:w,height:h}});
    assert.ok(trimMask.length>0,'the cabinet masks intersecting rim fragments');
    assert.ok(trimMask.every(face=>!inside(face,placement.frame[0][0]+2,lip+1)),'exposed trim stays visible');
    const solidFills=log=>log.filter(c=>c[0]==='terrain' && c[1]==='fill');
    const lone=solidFills(calls);
    assert.ok(lone.some(c=>c[5]===1),'the isolated cabinet retains its authored opaque enclosure');
    assert.ok(lone.every(c=>c[5]!==.82),'the enclosure has no obstruction fade on its own');
    const nearer=cabinet.clone();
    nearer.userData.cabinetId='second-cabinet';nearer.position.z-=12;
    cabinet.position.z+=55;
    stage.add(nearer);stage.updateMatrixWorld(true);fields.indexStage();fields.update(actor,1,camera,null,10000/unit);
    const pair=recorder();
    ObservationMap.draw(pair.canvas,fields.mapSnapshot(),{view:'follow',zoom:1,viewport:{width:w,height:h}});
    assert.ok(solidFills(pair.calls).some(c=>c[5]===.82),'a nearer cabinet permits the landmark behind it to show through');
    assert.equal(ObservationMap.placement(pair.canvas).angleOpacity,placement.angleOpacity);
  }finally{fields.dispose();for(const resource of resources)resource.dispose();}
});

test('a peer behind the avatar paints its live portrait through the minimap',()=>{
  const scene=new T.Scene(),stage=new T.Group(),camera=new T.PerspectiveCamera(46,720/540,1,24000);
  const body=new T.Group(),image={width:32,height:32},map=new T.Texture(image);
  const material=new T.SpriteMaterial({map}),sprite=new T.Sprite(material);
  body.userData.plateOccupant={};sprite.position.y=16;sprite.scale.set(32,32,1);
  body.add(sprite);stage.add(body);scene.add(stage);
  const fields=createPlateFields(T,{capabilities:{maxTextureSize:256}},scene,stage,[]);
  const actor={x:0,y:0,z:0,lookX:0,lookZ:1};
  camera.position.set(0,100,-350);camera.lookAt(0,16,0);camera.updateMatrixWorld();
  body.position.set(0,0,-50);
  try{
    const volume=createVisionVolume(T);
    fields.indexStage();volume.update(actor,{});
    function paintAt(x){
      body.position.x=x;fields.update(actor,0,camera,null,60,volume);
      sprite.visible=false;
      const frame=fields.mapFrame(),drawn=[];
      frame.textureTriangle=(_ctx,texture,a,b,c)=>drawn.push({texture,points:[a,b,c]});
      ObservationMap.draw(recorder().canvas,frame,{view:'follow',zoom:.25,viewport:{width:720,height:540},
        readSolids:bounds=>fields.mapSolids(null,bounds)});
      assert.ok(drawn.length>0 && drawn.every(face=>face.texture===image));
      assert.equal(sprite.visible,false);
      return drawn[0].points[0].x;
    }
    assert.ok(paintAt(0)>paintAt(12),'portrait moves with the peer behind the forward optical cut');
  }finally{fields.dispose();material.dispose();map.dispose();}
});


test('a triangle straddling the survey eye retains its visible area while a triangle behind the eye is excluded',()=>{
  const scene=new T.Scene(),stage=new T.Group(),camera=new T.PerspectiveCamera(46,720/540,1,24000);
  camera.position.set(0,125,-325);camera.lookAt(0,16,0);camera.updateMatrixWorld();
  scene.add(stage);
  const resources=[];
  function triangle(depths,color){
    const points=[[-.15,0], [.15,0], [0,.15]].map(([x,y],i)=>
      new T.Vector3(x,y,-depths[i]).applyMatrix4(camera.matrixWorld));
    const geometry=new T.BufferGeometry().setFromPoints(points);
    const material=new T.MeshBasicMaterial({color,side:T.DoubleSide});
    stage.add(new T.Mesh(geometry,material));resources.push(geometry,material);
  }
  triangle([2,2,-.3],0xff0000);triangle([.5,.5,.3],0x00ff00);triangle([-.5,-.5,-.3],0x0000ff);
  triangle([1.2,1.2,1.2],0xffff00);triangle([4,4,4],0xff00ff);
  const fields=createPlateFields(T,{capabilities:{maxTextureSize:256}},scene,stage,[]);
  try{
    fields.indexStage();fields.update({x:0,y:0,z:0,lookX:0,lookZ:1},0,camera);
    const {canvas,calls}=recorder();
    ObservationMap.draw(canvas,fields.mapSnapshot(),{view:'follow',zoom:1,viewport:{width:720,height:540}});
    assert.ok(calls.some(c=>c[0]==='terrain' && c[1]==='fill' && c[2]==='#ff0000'));
    assert.ok(!calls.some(c=>c[0]==='terrain' && c[1]==='fill' && c[2]==='#00ff00'));
    assert.ok(!calls.some(c=>c[0]==='terrain' && c[1]==='fill' && c[2]==='#0000ff'));
    const vertices=calls.filter(c=>c[0]==='terrain' && ['moveTo','lineTo'].includes(c[1])).map(c=>c.slice(-2));
    assert.ok(vertices.length>=3);
    assert.ok(vertices.every(([x,y])=>x>=-1e-6 && y>=-1e-6 && x<=720+1e-6 && y<=540+1e-6));
    for(const [scale,magnification,near] of [[1,1,1],[1,1.5,1.5],[1.5,1,1.5],[1.5,2,3]]){
      const drawing=recorder();
      const frame=ObservationMap.draw(drawing.canvas,fields.mapSnapshot(),{view:'follow',zoom:1,scale,magnification,viewport:{width:720,height:540}});
      const painted=color=>drawing.calls.some(c=>c[0]==='terrain' && c[1]==='fill' && c[2]===color);
      assert.equal(frame.nearMetres,near/unit);
      assert.equal(painted('#ffff00'),near<1.2);
      assert.ok(painted('#ff00ff'));
    }
  }finally{fields.dispose();for(const res of resources)res.dispose();}
});

test('the last pullback window keeps the optical angular separation through the body center',()=>{
  const w=720,h=540,camera=new T.PerspectiveCamera(46,w/h,1,24000);
  const primary={x:0,y:0,z:0,yaw:0},projector=createBlindSpotProjector(T,new T.Scene());
  const solids=[-.4,.4].map((x,i)=>({x,y:0,z:2,w:.04,h:.04,d:.04,round:true,color:i?'#ef3300':'#0088ee'}));
  const footprint=[[300,210],[420,210],[420,330],[300,330]];
  const {canvas,calls}=recorder();
  let previous;
  for(const cameraZ of [-.00001,0,.00001]){
    camera.position.set(0,0,cameraZ);camera.lookAt(0,0,50);camera.updateMatrixWorld();
    calls.length=0;
    const result=ObservationMap.draw(canvas,{primary,projector,solids,cameraBasis:cameraBasis(camera)},{
      view:'follow',zoom:4.99,physicalFootprint:footprint,viewport:{width:w,height:h}});
    assert.equal(result.aperture,'body');
    let vertices=[];
    const centers=[];
    for(const [layer,action,ink,,,,x] of calls){
      if(layer!=='terrain')continue;
      if(action==='beginPath')vertices=[];
      if(action==='moveTo'||action==='lineTo')vertices.push(x);
      if(action==='fill' && solids.some(s=>s.color===ink))centers.push((Math.min(...vertices)+Math.max(...vertices))/2);
    }
    assert.equal(centers.length,2);
    const separation=Math.abs(centers[1]-centers[0]);
    const width=Math.max(...result.frame.map(p=>p[0]))-Math.min(...result.frame.map(p=>p[0]));
    const height=Math.max(...result.frame.map(p=>p[1]))-Math.min(...result.frame.map(p=>p[1]));
    const fitted=h/(2*Math.tan(camera.fov*Math.PI/360))*Math.min(width/w,height/h);
    assert.ok(Math.abs(separation-fitted*.8/(2-cameraZ/unit))<1e-5);
    assert.ok(Math.abs((centers[0]+centers[1])/2-result.x)<1e-5);
    if(previous!==undefined)assert.ok(Math.abs(separation-previous)<1e-4);
    previous=separation;
  }
});
