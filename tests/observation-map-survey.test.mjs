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
import {worldToPlate} from '../plate/world-coordinates.js';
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

test('the map registers a real mesh vertex for vertex with the world at parity through pitch, bank and orbit',()=>{
  const scene=new T.Scene(),stage=new T.Group(),camera=new T.PerspectiveCamera(46,720/540,1,24000);
  const vertices=new Float32Array([-15,0,0,11,8,2,-10,5,-3]);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(vertices,3));
  const material=new T.MeshBasicMaterial({color:0xff0000,side:T.DoubleSide});
  const prop=new T.Mesh(geometry,material);
  prop.rotation.set(.12,-.42,.19);prop.scale.set(1.3,.85,1.2);prop.position.set(4,13,-52);
  prop.userData.plateId='floor';
  scene.add(stage);stage.add(prop);
  const remote=prop.clone();remote.position.x+=40000;remote.userData.plateId='remote';stage.add(remote);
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
        camera.lookAt(0,16,0);camera.rotateZ(.23);camera.updateMatrixWorld();
        fields.update(actor,0,camera);
        const {canvas,calls}=recorder();
        const reference=recorder();
        ObservationMap.draw(reference.canvas,fields.mapSnapshot(),{...opts,terrain:[floor]});
        ObservationMap.draw(canvas,fields.mapFrame(),{...opts,terrain:[floor],readSolids:bounds=>{
          const solids=fields.mapSolids(undefined,bounds);
          assert.deepEqual(solids.map(s=>s.model),[prop]);
          return solids;
        }});
        assert.deepEqual(calls,reference.calls,'bounded survey preserves every fill, vertex and pose');
        const index=calls.findIndex(c=>c[0]==='terrain' && c[1]==='fill' && c[2]==='#ff0000');
        assert.ok(index>=0,detail+' '+[yaw,pitch,roll,orbit]);
        const shape=calls.slice(calls.findLastIndex((c,j)=>j<index && c[1]==='beginPath')+1,index)
          .filter(c=>c[1]==='moveTo'||c[1]==='lineTo').map(c=>c.slice(-2));
        assert.equal(shape.length,3,'the triangle must never become a box face');
        for(const [i,[x,y]] of shape.entries()){
          const v=new T.Vector3().fromBufferAttribute(geometry.attributes.position,i).applyMatrix4(prop.matrixWorld).project(camera);
          assert.ok(Math.hypot(x-(1+v.x)*360,y-(1-v.y)*270)<1e-6);
        }
      }
    }
  }finally{ObservationMap.setDetail('medium');fields.dispose();geometry.dispose();material.dispose();}
});

test('the folded relief shows the Subgame Zero enclosure above and across the physical front lip',()=>{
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
    const path=calls.slice(calls.findLastIndex((c,i)=>i<clip && c[1]==='beginPath')+1,clip)
      .filter(c=>c[1]==='lineTo'||c[1]==='moveTo').map(c=>c.slice(-2));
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
    assert.ok(pixels.some(([,y])=>y<lip-22),'the cabinet enclosure was cropped above the lip');
    assert.ok(pixels.some(([,y])=>y>lip+3),'the enclosure should cross the lip in this pose');
    assert.ok(Math.min(...path.map(p=>p[1]))<lip-22,'the relief opens above the input footprint');
    // At unit-scale registration the cabinet crosses the same rim but now
    // covers x=425. Its exposed neighbor is left of the wider enclosure.
    assert.ok(trimMask.some(face=>inside(face,479.5,298.5)),'opaque cabinet enclosure covers the rear rim');
    assert.ok(trimMask.every(face=>!inside(face,355.5,298.5)),'exposed trim beside the same cabinet stays visible');
    trimMask.length=0;
    // Revisit the smaller housing and survey magnification of the original capture.
    ObservationMap.draw(canvas,fields.mapSnapshot(),{view:'follow',zoom:1,scale:.25,magnification:.25,viewport:{width:w,height:h}});
    assert.ok(trimMask.some(face=>inside(face,479.5,298.5)),'the foot covers the rim in the original crop');
    assert.ok(trimMask.every(face=>!inside(face,425.5,298.5)),'the original adjacent trim stays visible');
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
