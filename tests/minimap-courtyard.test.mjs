import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import {createPlateGame} from '../plate/plate-runtime.js';
import {TERRAIN_CHUNKS} from '../plate/courtyard-catalog.js';
import {createPlateRenderer} from '../plate/plate-render.js';
import {createFallbackRenderer} from '../plate/render-fallback.js';
import {createMinimapPins} from '../plate/minimap-pins.js';
import {createPinMapFrame} from '../plate/pin-map-frame.js';
import {arcadeColors} from '../plate/arcade-palette.js';
import {avatarRadius} from '../plate/plate-camera.js';
import {eyeHeading} from '../plate/avatar-eye.js';
import '../plate/observation-map.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const ui=readFileSync(new URL('../plate/plate-ui.js',import.meta.url),'utf8');
const paintPanes=ui.slice(ui.indexOf('function paintObservationPanes('),ui.indexOf('function refreshMapPresentation()'));
const drawMap=ui.slice(ui.indexOf('  function drawMap('),ui.indexOf('  if(showMap!==mapRequested)'));

// Real streamed terrain, renderer fields and map rasterizer. The world frame can
// stop after the map callback, before any graphics device submission.
function graphics(t){
  const context=new Proxy({measureText:()=>({width:32}),createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    getImageData:()=>({data:new Uint8ClampedArray(4)}),createLinearGradient:()=>({addColorStop(){}})},
    {get:(target,key)=>target[key]??(()=>{})});
  const doc={createElement(){return Object.assign(new EventTarget(),{style:{},dataset:{},append(){},remove(){},setAttribute(){},replaceChildren(){},getContext:()=>context});}};
  const canvas=Object.assign(doc.createElement(),{ownerDocument:doc,clientWidth:844,clientHeight:348,after(){}});
  const gl={MAX_VIEWPORT_DIMS:1,MAX_RENDERBUFFER_SIZE:2,getParameter:key=>key===1?[8192,8192]:8192};
  const engine={...T,TextureLoader:class{load(){return new T.Texture();}},WebGLRenderer:class{
    capabilities={isWebGL2:true};
    getContext(){return gl;}
    setDrawingBufferSize(){}
    dispose(){}
  }};
  for(const [key,value] of Object.entries({THREE:engine,document:doc,Path2D:class{rect(){}moveTo(){}lineTo(){}closePath(){}},window:new EventTarget(),devicePixelRatio:1,localStorage:{getItem:()=>null,setItem(){}}})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
  }
  return canvas;
}

test('the same live World peer keeps a single angled portrait across both field rims',async t=>{
  const {sharedJungleWorld}=await import('../plate/shared-jungle-world.js');
  const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
  game.start({mode:'play'});
  let renderer;
  t.after(()=>{renderer?.destroy();game.destroy();});
  const state=game.getState(),{x,y,z}=state.actor;
  const peer={id:'demo-sol',kind:'approximation',ordinal:3,bot:true,color:0xc3a2ff,x,y,z:z-420};
  const screen=Object.assign(graphics(t),{width:1280,height:720,clientWidth:1280,clientHeight:720});
  renderer=createPlateRenderer(screen);
  renderer.setView('follow');
  const rows=[];
  for(const [center,outer] of [[16,24],[12,21.75],[6,10],[12,21.75],[16,24]]){
    renderer.fields.setRadii(center,outer);
    renderer.draw({...state,peers:[peer],peerSpace:'local-demo',tick:state.tick+rows.length},
      {wakeMap:true,reducedMotion:true,drawMap(){
        const sprite=renderer.fields.mapSolids().find(v=>v.model?.parent?.userData?.plateOccupant?.tint===peer.color)?.model;
        assert.ok(sprite?.isSprite && sprite.visible,'full portrait at '+center+' m Center radius');
        const body=sprite.parent;
        rows.push({layer:sprite.layers.mask,far:body.userData.plateOccupant.far,
          pose:[...body.position.toArray(),...sprite.scale.toArray()],portrait:sprite.material.map.image});
        return {visionOpacity:0};
      }});
  }
  assert.deepEqual(rows.map(r=>[r.layer,r.far]),[[8,false],[1,false],[1,true],[1,false],[8,false]]);
  assert.equal(rows[0].portrait.width,64);
  for(const row of rows.slice(1)){
    assert.deepEqual(row.pose,rows[0].pose);
    assert.ok(row.portrait===rows[0].portrait,'same pose must keep the same cached portrait');
  }
});

test('Canvas keeps the same angled peer until the distant-dot handoff',async t=>{
  const {residentPortrait}=await import('../plate/marble-surface.js');
  const {peerFinish}=await import('../plate/marble-motion.js');
  const {avatarFrameRatio}=await import('../plate/gravy-avatar.js');
  const screen=graphics(t),ctx=screen.getContext('2d'),images=[];
  Object.assign(ctx,{canvas:screen,globalAlpha:1,drawImage(tile){images.push(tile);}});
  const renderer=createFallbackRenderer(screen,{canControl:()=>false});
  t.after(()=>renderer.destroy());
  const map={id:'backup-strats',spawn:[200,0],waitRoom:{anchor:{x:0,y:0,z:0}},
    room:{width:400,depth:2400,floor:0,landmarks:[],barriers:[]}};
  const actor={x:200,y:0,z:50,facing:1,lookX:0,lookZ:1};
  const peer={id:'demo-sol',kind:'approximation',ordinal:3,bot:true,color:0xc3a2ff,x:200,y:0,z:470};
  const state={actor,map,mapId:map.id,devices:[],mode:'play',tick:0,peers:[peer]};
  const target=residentPortrait(screen.ownerDocument,peer.color,avatarFrameRatio,peerFinish(peer),new T.Matrix4().elements);
  renderer.setView('follow');
  for(const [center,outer] of [[16,24],[12,21.75],[6,10],[12,21.75],[16,24]]){
    images.length=0;
    renderer.fields.setRadii(center,outer);
    state.tick++;
    renderer.draw(state,{wakeMap:true,reducedMotion:true});
    assert.ok(images.includes(target.canvas),'matching portrait at '+center+' m Center radius');
  }
});

test('registered land uses the supplied exterior without the old counter, route markings or fallback layout',async t=>{
  const {buildWorldLandmarks,isWorldFoundation,foundationCabinets}=await import('../plate/world-landmarks.js');
  graphics(t);
  const scene=new T.Group(),resources=new Set(),own=object=>{resources.add(object);return object;};
  t.after(()=>{for(const object of resources)object.dispose();});
  const space={plates:[{id:'sample',minX:560,maxX:625,minZ:300,maxZ:650,floor:720,thickness:12}]};
  buildWorldLandmarks(T,scene,own,{places:[],space});
  assert.ok(scene.children.some(p=>p.userData.staticGround && !p.userData.plateId));
  scene.clear();
  buildWorldLandmarks(T,scene,own,undefined,undefined,space);
  assert.ok(scene.children.length);
  assert.ok(scene.children.every(p=>p.userData.plateId==='sample'));
  scene.clear();
  buildWorldLandmarks(T,scene,own,{places:[],space},undefined,{plates:[]});
  assert.equal(scene.children.length,0);
  const device={id:'sample',normalX:0,normalZ:1,slot:2,lodMetres:16};
  const mount=foundationCabinets([device]);
  assert.ok(!mount.changed([{...device}]));
  for(const key of ['normalX','normalZ','slot','lodMetres'])assert.ok(mount.changed([{...device,[key]:5}]));
  const hub={sharedJungle:{},worldFoundation:true};
  assert.equal(isWorldFoundation(hub),true);
  for(const patch of [{worldFoundation:false},{waitRoom:true},{cabinetExhibit:{}},{sharedJungle:null}]){
    assert.equal(isWorldFoundation({...hub,...patch}),false);
  }
});

for(const [name,create] of [['WebGL',createPlateRenderer],['Canvas',createFallbackRenderer]]){
  test(name+' mounts one measured car, carries its real heading and reverses the detailed and distant handoff',async t=>{
    const {sharedJungleWorld}=await import('../plate/shared-jungle-world.js');
    const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
    game.start({mode:'play'});
    let renderer;
    t.after(()=>{renderer?.destroy();game.destroy();});
    renderer=create(graphics(t));
    renderer.fields.setRadii(12,21.75);
    const simulation=game.getState(),actor=simulation.actor,driving=game.driving;
    const xyz=({x,y,z})=>[x,y,z];
    const original=xyz(actor);
    let calls=0;
    function models(view='follow',current=driving.view(game.getState())){
      renderer.setView(view);
      let result;
      renderer.draw({...current,peers:[],tick:current.tick+(++calls)},{wakeMap:true,reducedMotion:true,drawMap(){
        const entries=renderer.fields.mapSolids();
        result=entries.filter(e=>e.model?.userData?.residentVehicle==='car');
        assert.ok(!entries.some(e=>e.surveyId==='peer:local-comma-car'));
        assert.ok(!entries.some(e=>e.model?.parent?.userData?.plateOccupant));
        return {visionOpacity:0};
      }});
      assert.ok(result);
      assert.deepEqual(xyz(game.getState().actor),original);
      return result.map(e=>e.model);
    }
    assert.deepEqual(models(),[]);
    assert.ok(driving.park(simulation));
    const [car]=models('first');
    assert.ok(car?.isGroup);
    const parkedParent=car.parent;
    assert.equal(car.rotation.y,Math.atan2(-actor.lookX,-actor.lookZ)||0);
    assert.equal(driving.pose.lookX,undefined);
    const sample={tMs:1000,xMm:0,yMm:0,zMm:0,yawMrad:749};
    assert.equal(game.acceptVehicleInput({trip:'2'.repeat(32),segment:0,sample}),true);
    const [hull,pane,distant]=car.children;
    assert.ok(pane.glassLod && distant.material===hull.material && !car.userData.plateOccupant);
    // WebGL attaches the pre-existing floating session name at y=46.
    for(const child of car.children){
      if(child.isMesh)assert.ok(!child.material.map && !child.geometry.attributes.uv);
      else assert.ok(child.isSprite && child.userData.peerLabel && child.position.y===46);
    }
    for(const [dz,far] of [[99,false],[930,true],[142,false]]){
      assert.equal(driving.locate({x:actor.x,y:actor.y,z:actor.z-dz}),true);
      const displayed=models();
      assert.equal(displayed.length,1);
      assert.equal(displayed[0],car);
      assert.deepEqual(xyz(car.position),[actor.x,-actor.y,actor.z-dz]);
      assert.equal(car.rotation.y,-.749);
      assert.deepEqual([hull.visible,pane.visible,distant.visible],[!far,!far,far]);
      assert.equal(driving.pose.vehicle,undefined);
    }
    assert.equal(driving.setMounted(true),true);
    assert.deepEqual(models('first'),[]);
    assert.equal(models('follow')[0],car);
    if(name==='WebGL'){
      assert.notEqual(car.parent,parkedParent);
      assert.ok(car.parent.children.some(child=>child.name==='Rear blind spot'));
    }
    assert.equal(driving.setMounted(false),true);
    driving.markStale();
    assert.equal(models('first')[0],car);
    assert.equal(car.parent,parkedParent);
    driving.configure({car:false});
    assert.deepEqual(models(),[]);
  });

  test(name+' follows View Car to its real private LA station without duplicating the visitor',async t=>{
    const {sharedJungleWorld}=await import('../plate/shared-jungle-world.js');
    const {enterLACabinet}=await import('../plate/la-cabinet.js');
    const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
    let renderer;
    t.after(()=>{renderer?.destroy();game.destroy();});
    game.start({mode:'play'});
    renderer=create(graphics(t));
    const driving=game.driving;
    driving.bindCamera(renderer.cameraState);
    const devices=game.getState().devices.map(d=>d.id);
    assert.ok(driving.park(game.getState()));
    const visit=enterLACabinet(game);
    assert.ok(visit && driving.selectCamera('follow'));
    let mounted;
    for(let i=0;i<2;i++){
      const state=visit.display(driving.view(game.getState()));
      assert.equal(state.mapId,visit.id);
      renderer.draw({...state,tick:state.tick+i},{wakeMap:true,reducedMotion:true,drawMap(){
        const bodies=renderer.fields.mapSolids().filter(s=>s.model?.userData?.residentVehicle==='car');
        assert.equal(bodies.length,1);
        const model=bodies[0].model;
        assert.deepEqual(model.position.toArray(),[308,-430,-60]);
        if(name==='WebGL')assert.ok(model.parent.children.some(c=>c.name==='Rear blind spot'));
        mounted=model;
        return {visionOpacity:0};
      }});
      assert.ok(mounted);
      assert.equal(driving.mounted,false);
      assert.equal(game.getState().mapId,'backup-strats');
      assert.deepEqual(game.getState().devices.map(d=>d.id),devices);
      if(!i){
        const sample={tMs:1,xMm:0,yMm:0,zMm:0,yawMrad:150};
        assert.ok(game.acceptVehicleInput({trip:'2'.repeat(32),segment:0,sample}));
        mounted=null;
      }
    }
    assert.equal(mounted.rotation.y,-.15);
  });

  test(name+' draws only the new resident carriers and releases the ride without dropping its passenger',async t=>{
    let renderer;
    t.after(()=>renderer?.destroy());
    const screen=graphics(t),frames=[];
    Object.assign(screen.getContext('2d'),{canvas:screen,globalAlpha:1});
    renderer=create(screen,{onFrameVertices:(...stats)=>frames.push(stats)});
    const map={id:'backup-strats',spawn:[200,0],waitRoom:{anchor:{x:0,y:0,z:0}},
      room:{width:480,depth:3200,floor:0,landmarks:[],barriers:[]}};
    const actor={x:200,y:0,z:50,facing:1,lookX:0,lookZ:1024};
    const peer={id:'carrier-view',kind:'approximation',ordinal:2,bot:true,color:0xff8000,x:200,y:-28,z:215};
    let tick=0;
    renderer.setView('first');
    renderer.fields.setRadii(12,21.75);
    function view(form){
      const vehicle=form && {form,heading:.35,elapsed:3};
      const state={actor,map,mapId:map.id,devices:[],mode:'play',tick:++tick,peers:[{...peer,vehicle}]};
      let portrait;
      renderer.draw(state,{wakeMap:true,reducedMotion:true,drawMap(){
        const solids=renderer.fields.mapSolids();
        if(name==='WebGL'){
          portrait=solids.find(s=>s.model?.parent?.userData?.plateOccupant)?.model;
          assert.ok(portrait?.isSprite && portrait.visible);
          return {visionOpacity:0};
        }
        assert.equal(solids.filter(s=>s.surveyId==='peer:'+peer.id).length,1);
        return {visionOpacity:1};
      }});
      if(name==='WebGL'){
        const rides=portrait.parent.children.filter(m=>m.userData.residentVehicle);
        assert.equal(rides.length,form?1:0);
        assert.equal(portrait.scale.x,form && form!=='lift' && form!=='cockpit'?18:36);
        if(form){
          const [ride]=rides,[,pane,distant,main,tail]=ride.children;
          assert.equal(ride.userData.residentVehicle,form);
          assert.ok(pane.visible && pane.glassLod && !distant.visible);
          if(form==='cockpit' || form==='lift'){
            assert.ok(tail.isMesh);assert.equal(main.rotation.y,Math.PI/4);
          }else assert.equal(ride.children.length,3);
          assert.equal(ride.rotation.y,.35);
        }
      }else return frames.at(-1);
    }
    const baseline=view(undefined);
    // Each opening adds three four-sided bands and a spine behind a two-triangle
    // pane. A boat replaces a plank face. A door keeps its original pull stile.
    const doors=(base,count)=>[base+26*count,22+2*count];
    const planks=(base,screen)=>[base+24*6,screen+2*6];
    const faces={cockpit:doors(438,4),lift:doors(438,4),compact:doors(842,2),tourer:doors(910,4),
      runabout:planks(244,4),launch:planks(222,22)};
    for(const [form,[solid,glass]] of Object.entries(faces)){
      const result=view(form);
      if(name==='Canvas')assert.deepEqual(result.map((n,i)=>n-baseline[i]),[3*(solid+glass),solid,glass,0],form);
    }
    assert.deepEqual(view(undefined),baseline);
  });

  test(name+' draws the registered foundation without legacy court art and can reopen the previous layout',async t=>{
    const {sharedJungleWorld}=await import('../plate/shared-jungle-world.js');
    const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
    game.start({mode:'play'});
    let renderer;
    t.after(()=>{renderer?.destroy();game.destroy();});
    const state=game.getState(),hub=state.map,course=hub.sharedJungle;
    const board=hub.jungleGround.exterior.plates.find(p=>p.region==='spiral-boards');
    assert.ok(board);
    const exterior={...hub.jungleGround.exterior,plates:[board],solids:[],roundSolids:[],
      terrainPreview:null,courtyardResidency:null};
    const seats=Array.from({length:100},(_,i)=>({number:i+1,normal:[0,-1,0],forward:[0,0,-1],
      width:36,depth:40,surface:[course.spawn[0]+(i%2)*44,course.spawn[1],course.space.spawnZ+Math.floor(i/2)*44]}));
    const map={...hub,worldFoundation:true,worldLayout:{places:[],space:exterior},
      sharedJungle:{...course,lineup:{seats}},jungleGround:{...hub.jungleGround,exterior}};
    const devices=state.devices.slice(0,1);
    renderer=create(graphics(t));
    function draw(current,trial=false,visible=true){
      let parts;
      renderer.draw({...state,map:current,devices,ratRaceActive:trial,raceExteriorVisible:visible},
        {wakeMap:true,reducedMotion:true,drawMap(){
          parts=renderer.fields.mapSolids();
          return {visionOpacity:0};
        }});
      return parts;
    }
    const inside=draw(map);
    const ground=parts=>parts.filter(p=>p.model?.name.startsWith('Super S9 / ')).map(p=>p.model);
    const device=parts=>parts.find(p=>p.cabinetRoot?.userData.cabinetId===devices[0].id);
    const isBoard=p=>p.model?.userData.plateId===board.id;
    const landmarks=parts=>parts.map(p=>p.model?.userData.landmarkId).filter(Boolean);
    const blocks=parts=>parts.filter(p=>p.model?.name==='Starting blocks').map(p=>p.model);
    const [fixed]=blocks(inside);
    assert.equal(blocks(inside).length,1);
    assert.ok(fixed.userData.staticGround && !fixed.material.map);
    assert.equal(fixed.geometry.index.count,4048*3);
    assert.ok(ground(inside).length>0);
    for(const piece of ground(inside)){
      assert.ok(piece.geometry.getAttribute('color'),'the surveyed face inks are native vertex colors');
      assert.ok(!piece.geometry.getAttribute('uv') && !piece.material.map,'ground has no surface images');
    }
    assert.ok(device(inside));
    assert.ok(inside.some(isBoard));
    assert.deepEqual(landmarks(inside),[]);
    const hidden=draw(map,true,false);
    assert.equal(ground(hidden).length,ground(inside).length);
    assert.ok(ground(hidden).every((p,i)=>p===ground(inside)[i]));
    assert.ok(!device(hidden) && !hidden.some(isBoard));
    assert.equal(blocks(hidden)[0],fixed);
    const restored=draw(map,true,true);
    assert.equal(device(restored).cabinetRoot,device(inside).cabinetRoot);
    assert.equal(blocks(restored)[0],fixed);
    assert.equal(blocks(draw(map))[0],fixed);
    assert.ok(restored.some(isBoard));
    devices[0]={...devices[0],x:905,y:199,z:163,yaw:.3};
    const moved=device(draw(map)).cabinetRoot;
    assert.deepEqual(moved.position.toArray(),[905,-199,163]);
    assert.equal(moved.rotation.y,.3);
    devices[0].x+=12;
    assert.equal(device(draw(map)).cabinetRoot.position.x,917);
    const archive=draw({...map,worldFoundation:false,sharedJungle:{...course,lineup:undefined}});
    assert.equal(blocks(archive).length,0);
    assert.ok(landmarks(archive).length>0);
    assert.ok(archive.length>inside.length);
    assert.equal(draw(map).length,inside.length);
  });

  test(name+' keeps private room architecture independent of the shared Jungle trial',async t=>{
    const {sharedJungleWorld}=await import('../plate/shared-jungle-world.js');
    const {createWorldPlay}=await import('../plate/world-play.js');
    const data=new Map(),browser=Object.assign(new EventTarget(),{
      localStorage:{getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)},
      document:{cookie:''},location:new URL('https://fixture.invalid/'),crypto,performance,setTimeout,clearTimeout
    });
    const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
    game.start({mode:'play'});
    const world=createWorldPlay(game,()=>null,()=>{},browser);
    t.after(()=>{world.disconnect();game.destroy();});
    const rooms=world.waitRooms;
    const made=await rooms.command({op:'create',name:'Study',admission:'approval'});
    await rooms.command({op:'enter',roomId:made.rooms[0].id});
    let renderer;
    t.after(()=>renderer?.destroy());
    renderer=create(graphics(t));
    const scene=()=>world.view(game.getState());
    const room=scene().map;
    assert.ok(room.waitRoom && room.sharedJungle);
    const measured=new Set(room.jungleGround.measured.plates.map(p=>p.id));
    function draw(){
      let solids;
      renderer.draw(scene(),{wakeMap:true,reducedMotion:true,drawMap(){
        solids=renderer.fields.mapSolids();
        return {visionOpacity:0};
      }});
      return solids;
    }
    const trial=p=>p.model?.name.startsWith('Super S9 / ') || p.model?.userData.plateId?.startsWith('jungle-tree-');
    const inside=draw();
    assert.ok(inside.some(p=>measured.has(p.model?.userData.plateId)));
    assert.ok(!inside.some(trial));
    assert.ok(game.setRatRaceActive(true));
    for(const visible of [true,false]){
      assert.ok(game.setRaceExteriorVisible(visible));
      const next=draw();
      assert.equal(next.length,inside.length);
      assert.ok(next.every((p,i)=>p.model===inside[i].model));
    }
    await rooms.command({op:'leave'});
    assert.ok(!scene().map.waitRoom && scene().ratRaceActive);
    assert.ok(draw().some(trial));
  });

  test(name+' keeps a deliberately selected stationary lens fixed during player movement and restores the manual shot',async t=>{
    const game=createPlateGame(null,{async readTerrainTile(id){
      return JSON.parse(readFileSync(new URL('..'+TERRAIN_CHUNKS[id].url,import.meta.url)));
    }});
    t.after(()=>game.destroy());
    game.start();
    for(let i=0;i<8;i++){game.step();await new Promise(done=>setImmediate(done));}
    let renderer;
    t.after(()=>renderer?.destroy());
    const canvas=graphics(t);renderer=create(canvas);
    const captured=Error('Captured camera');
    function lens(openingCamera){
      let camera;
      assert.throws(()=>renderer.draw(game.getState(),{openingCamera,wakeMap:true,reducedMotion:true,observeCabinet(_,view){
        camera=view.clone();throw captured;
      }}),error=>error===captured);
      camera.updateMatrixWorld();
      return camera;
    }
    renderer.setView('free');renderer.setZoom(2);
    const eyes=[];
    for(const [w,h] of [[844,390],[390,844]]){
      canvas.clientWidth=w;canvas.clientHeight=h;
      const first=lens(true);
      assert.equal(renderer.viewState().view,'director');
      assert.equal(renderer.viewState().zoom,1);
      assert.equal(first.aspect,w/h);
      eyes.push(first.position.toArray());
      const prior=game.getState().actor;
      game.press('forward');game.step(44);game.press('forward',false);
      const moved=game.getState().actor;
      assert.notDeepEqual([moved.x,moved.z],[prior.x,prior.z]);
      assert.deepEqual(lens(true).matrixWorld.elements,first.matrixWorld.elements);
    }
    assert.deepEqual(eyes[0],eyes[1]);
    game.takeControl();lens(false);
    assert.equal(renderer.viewState().view,'free');assert.equal(renderer.viewState().zoom,2);
    const slot=renderer.viewState().slots.find(s=>s.id==='court/4');
    renderer.setView('director',slot.id);
    const fixed=lens(false);
    assert.deepEqual(fixed.position.toArray(),[slot.eye.x,-slot.eye.y,slot.eye.z]);
    const before=structuredClone(game.getState().actor);
    renderer.orbit(21,-15);
    const adjusted=lens(false);
    assert.notDeepEqual(adjusted.matrixWorld.elements,fixed.matrixWorld.elements);
    assert.deepEqual(lens(true).position.toArray(),eyes[0],'the returning title starts on the unmodified automatic eye');
    renderer.orbit(-8,9);
    assert.notDeepEqual(lens(true).position.toArray(),eyes[0]);
    assert.deepEqual(lens(false).matrixWorld.elements,adjusted.matrixWorld.elements,'Start restores the manual gameplay station');
    assert.deepEqual(before,game.getState().actor);
    renderer.setView('director','auto');lens(false);
    assert.equal(renderer.viewState().slot,'auto');
  });

  test(name+' frames workshop bounds and restores a flown courtyard camera without moving the body',async t=>{
    const game=createPlateGame(null,{async readTerrainTile(id){
      return JSON.parse(readFileSync(new URL('..'+TERRAIN_CHUNKS[id].url,import.meta.url)));
    }});
    t.after(()=>game.destroy());
    game.start({mode:'play'});
    for(let i=0;i<8;i++){game.step();await new Promise(done=>setImmediate(done));}
    let renderer;
    t.after(()=>renderer?.destroy());
    const canvas=graphics(t),state=game.getState();
    renderer=create(canvas,{cameraSmoothing:()=>true});
    const before=structuredClone(state.actor),observed=Error('Captured camera');
    function lens(input=state){
      let view;
      assert.throws(()=>renderer.draw(input,{reducedMotion:true,wakeMap:true,observeCabinet(_,camera){
        view=camera.clone();throw observed;
      }}),error=>error===observed);
      view.updateMatrixWorld();
      return view;
    }
    renderer.selectCameraMap(state.map);
    renderer.setView('follow');renderer.setZoom(.48);
    renderer.setView('free');renderer.setZoom(2);
    lens();renderer.orbit(31,-17);renderer.fly(1,0,0,.2);
    const parked=lens(),previous=renderer.viewAngles();
    const bounds={min:[500,-437,42],max:[616,-320,232]};
    renderer.frameSelection(bounds);
    assert.equal(renderer.viewState().view,'free');
    for(const [w,h] of [[844,390],[390,844]]){
      canvas.clientWidth=w;canvas.clientHeight=h;
      const view=lens({...state,actor:{...state.actor,x:state.actor.x+.75,z:state.actor.z+.5}});
      const focus=new T.Vector3(558,-378.5,137).project(view);
      assert.ok(Math.hypot(focus.x,focus.y)<1e-8);
      for(const x of [500,616])for(const y of [-437,-320])for(const z of [42,232]){
        const p=new T.Vector3(x,y,z).project(view);
        assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<=1);
      }
    }
    renderer.orbit(18,-21);renderer.fly(0,0,1,.2);renderer.setZoom(3);
    renderer.restoreSelectionView();
    assert.deepEqual(renderer.viewAngles(),previous);
    canvas.clientWidth=844;canvas.clientHeight=348;
    assert.deepEqual(lens().matrixWorld.elements,parked.matrixWorld.elements);
    assert.throws(()=>renderer.restoreSelectionView(),/No workshop view/);
    renderer.setView('follow');
    assert.equal(renderer.viewState().zoom,.48);
    assert.deepEqual(game.getState().actor,before);
    renderer.frameSelection(bounds);
    renderer.selectCameraMap({id:'another-map'});
    assert.throws(()=>renderer.restoreSelectionView(),/No workshop view/);
    assert.throws(()=>renderer.frameSelection(bounds),/courtyard/);
    assert.equal(renderer.viewState().view,'follow');
  });

  test(name+' bookmark pose uses the current display basis and never dispatches an avatar turn',async t=>{
    const game=createPlateGame(null,{async readTerrainTile(id){
      return JSON.parse(readFileSync(new URL('..'+TERRAIN_CHUNKS[id].url,import.meta.url)));
    }});
    t.after(()=>game.destroy());
    game.start({mode:'play'});
    for(let i=0;i<8;i++){game.step();await new Promise(done=>setImmediate(done));}
    let renderer;
    t.after(()=>renderer?.destroy());
    renderer=create(graphics(t),{turnAvatar:()=>assert.fail('Unexpected avatar rotation')});
    const paint=()=>renderer.draw(game.getState(),{reducedMotion:true,wakeMap:true,drawMap:()=>({visionOpacity:0})});
    const state=game.getState(),before=structuredClone(state.actor);
    renderer.setView('follow');paint();
    assert.equal(renderer.bookmarkMapId,state.mapId);
    assert.equal(renderer.usesBodyLook(state.map),true);
    assert.equal(renderer.cameraHeightAt(1),renderer.viewState().cameraHeight);
    renderer.setView('free');paint();renderer.orbit(78,-32);renderer.fly(.3,.1,.2,.15);
    const pose=renderer.observerPose();
    assert.ok(Math.hypot(pose.x,pose.y,pose.z)>0);
    renderer.setView('follow');assert.equal(renderer.restoreObserverPose(pose),false);
    renderer.setView('free');const revision=renderer.cameraInputRevision;
    assert.equal(renderer.restoreObserverPose(pose),true);paint();
    assert.ok(renderer.cameraInputRevision>revision);assert.deepEqual(renderer.observerPose(),pose);
    renderer.setView('director','auto');renderer.restoreOrbitAngles(-.72,.333);paint();
    assert.deepEqual(renderer.viewAngles().slice(1,3),[-.72,.333]);
    assert.deepEqual(game.getState().actor,before);
  });
  test(name+' paints and refreshes a pinned courtyard on a phone-sized minimap',async t=>{
    const game=createPlateGame(null,{async readTerrainTile(id){
      return JSON.parse(readFileSync(new URL('..'+TERRAIN_CHUNKS[id].url,import.meta.url)));
    }});
    t.after(()=>game.destroy());
    game.start({mode:'play'});
    for(let i=0;i<8;i++){game.step();await new Promise(done=>setImmediate(done));}
    let renderer;
    t.after(()=>renderer?.destroy());
    renderer=create(graphics(t));
    renderer.setView('follow');
    const {actor,mapId}=game.getState();
    const minimapPins=createMinimapPins({makeId:()=>'spawn'});
    minimapPins.create(mapId,{type:'point',position:{x:actor.x,y:avatarRadius-actor.y,z:actor.z},yaw:eyeHeading(actor)});
    const shapes=[];
    let fills=0,expectedSurfaceAlpha=1;
    let path=[];
    const ctx={clearRect(){shapes.length=0;fills=0;},save(){},restore(){},beginPath(){path=[];},closePath(){},clip(){},
      moveTo(x,y){path.push([x,y]);},lineTo(x,y){path.push([x,y]);},ellipse(){},
      fill(){if(this.globalAlpha>0)fills++;if(this.globalAlpha===expectedSurfaceAlpha)shapes.push([this.fillStyle,path]);},stroke(){}};
    const properties=new Map();
    const dock={dataset:{},clientWidth:836,clientHeight:39,style:{
      getPropertyValue:key=>properties.get(key)??'',setProperty:(key,value)=>properties.set(key,value)}};
    const observationMap={hidden:true,style:{},dataset:{},clientWidth:78,clientHeight:39,parentElement:dock,
      getContext:()=>ctx,setAttribute(){},getAttribute(){}};
    dock.children=[observationMap];
    const runtime={renderer,THREE:T,film:false,behindDock:false,ObservationMap,observationMap,minimapPins,createPinMapFrame,feeds:[],
      arcadeColors,performance,normal:1,hologram:ObservationMap.layer.hologram,layout:'second',viewMode:'second'};
    const paint=runInNewContext('let preparePinMap,lastPinSample,mapWork;\n'+paintPanes+drawMap+'\ndrawMap',runtime);
    function pane(type,time){
      if(minimapPins.forMap(mapId)[0].type!==type)minimapPins.update(mapId,'spawn',{type});
      runtime.time=time;
      paint();
      assert.equal(observationMap.hidden,false);
      assert.equal(observationMap.style.opacity,String(ObservationMap.layer.hologram));
      assert.ok(shapes.length,type+' pin should draw fully lit surfaces');
      return shapes.slice();
    }
    function frame(time){
      const state=game.getState();
      Object.assign(runtime,{state,local:state});
      let result;
      renderer.draw(state,{reducedMotion:true,wakeMap:true,drawMap(){
        // Pin changes must be visible immediately, even inside the 100 ms sample period.
        const first=minimapPins.forMap(mapId)[0].type,second=first==='point'?'directional':'point';
        result={[first]:pane(first,time),[second]:pane(second,time+1)};
        return {visionOpacity:0};
      }});
      assert.ok(result,'renderer supplied the map frame');
      return result;
    }
    const first=frame(0);
    assert.notDeepEqual(first.point,first.directional);
    game.press('forward',true);
    game.step(12);
    game.press('forward',false);
    const next=game.getState().actor;
    assert.ok(Math.hypot(next.x-actor.x,next.z-actor.z)>0);
    const moved=frame(110);
    game.turnAvatar(68,24);
    const turned=frame(220);
    expectedSurfaceAlpha=.26;
    minimapPins.update(mapId,'spawn',{enabled:false});
    runtime.time=222;
    paint();
    assert.ok(shapes.length>0,'the compact map stays visible without an enabled pin');
    minimapPins.remove(mapId,'spawn');
    runtime.time=223;
    paint();
    assert.ok(shapes.length>0 && fills>0,'a fresh profile receives bright local geometry without creating a pin');
    assert.equal(minimapPins.forMap(mapId).length,0);
    for(const type of ['point','directional']){
      assert.notDeepEqual(moved[type],first[type],type+' pin after walking');
      assert.notDeepEqual(turned[type],moved[type],type+' pin after turning');
    }
  });
}

test('a layout replacement keeps old program owners until the new draw, even through an interrupted frame',async t=>{
  const game=createPlateGame(null,{async readTerrainTile(id){
    return JSON.parse(readFileSync(new URL('..'+TERRAIN_CHUNKS[id].url,import.meta.url)));
  }});
  t.after(()=>game.destroy());
  game.start();
  for(let i=0;i<8;i++){game.step();await new Promise(done=>setImmediate(done));}
  let renderer;
  t.after(()=>renderer?.destroy());
  renderer=createPlateRenderer(graphics(t));
  const stop=Error('display interrupted');
  const dispose=T.Material.prototype.dispose,orders=new Map();
  let phase;
  T.Material.prototype.dispose=function(){
    if(!orders.has(this))orders.set(this,[]);
    orders.get(this).push(phase);
    return dispose.call(this);
  };
  t.after(()=>{T.Material.prototype.dispose=dispose;});
  function draw(){
    phase='building';
    assert.throws(()=>renderer.draw(game.getState(),{reducedMotion:true,observeCabinet(){
      phase='drawing';
      throw stop;
    }}),error=>error===stop);
  }
  draw();
  const released=new Set();
  for(let i=0;i<3;i++){
    const previous=game.getState().map.space.courtyardResidency;
    game.refreshWorldLayout();
    assert.notEqual(previous.base,game.getState().map.space.courtyardResidency.base);
    orders.clear();
    draw();
    const owners=[...orders].filter(([,events])=>events.includes('drawing'));
    assert.ok(owners.length>0,'old program owners released after replacement');
    for(const [mat,events] of owners){
      assert.deepEqual(events,['drawing']);
      assert.ok(!released.has(mat));
      released.add(mat);
    }
    orders.clear();
    draw();
    assert.ok([...orders.keys()].every(m=>!released.has(m)));
  }
});
