import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {TERRAIN_CHUNKS} from '../plate/courtyard-catalog.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {courtyardInputs} from './courtyard-inputs.mjs';
import {BASIS_SCALE} from '../plate/plate-movement.js';
import {plateFloorAt} from '../plate/tectonic-plates.js';
import {cameraStations,createCinematicCamera,cinematicFov,clearCameraSight} from '../plate/cinematic-camera.js';
import {createCameraAim} from '../plate/camera-aim.js';
import {createCameraViewState,pixelPose} from '../plate/plate-camera.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

function fixture(state,aspect=16/9){
  const cinema=createCinematicCamera();
  cinema.mount(state.map,cameraStations(state));
  const camera=new T.PerspectiveCamera(cinematicFov(aspect),aspect,1,50000),center=new T.Vector3();
  const aim=createCameraAim(T,camera);
  function draw(frame,id='auto',opening=false){
    const shot=cinema.frame(camera,center,frame,id,opening,aspect);
    aim(center,Math.atan2(camera.position.x-center.x,camera.position.z-center.z),shot.id);
    camera.updateMatrixWorld();
    return shot;
  }
  return {cinema,camera,center,draw};
}

function assertVisible(camera,{x,y,z}){
  const body=new T.Vector3(x,16-y,z).applyMatrix4(camera.matrixWorldInverse);
  for(const [coordinate,f] of [[body.x,0],[body.y,5]]){
    const p=camera.projectionMatrix.elements[f];
    assert.ok(-body.z-Math.abs(coordinate*p)>=16*Math.hypot(1,p),'whole sphere in frame');
  }
}

test('explicit cinematic views hold registered sightlines across cabinet boundaries in portrait and landscape',()=>{
  for(const [deviceId,route] of [[undefined,.3],['subgame-8',.3],['drive-revive',.6],['propeller-ride',.3],['propeller-ride',.96]]){
    const {game,step,view:activity}=courtyardInputs(route);
    try{
      const initial=game.start({deviceId});
      const views=[16/9,390/844].map(aspect=>({...fixture(initial,aspect),seen:new Set()}));
      for(let tick=0;tick<=2800;tick+=8){
        const live=game.getState();
        assert.equal(live.mode,'play');assert.equal(live.openingActivity,undefined);
        const state={...live,actor:pixelPose(live.actor),openingActivity:activity()};
        const {x,y,z}=state.actor;
        for(const view of views){
          const shot=view.draw(state,'subgame-0',true);
          const pose=view.camera.matrixWorld.elements;
          assert.ok(clearCameraSight(state.map,shot.eye,{x,y:y-16,z}));
          assert.ok(view.camera.position.distanceTo(new T.Vector3(x,16-y,z))>500);
          assertVisible(view.camera,state.actor);
          if(view.id===shot.id){
            assert.deepEqual(pose,view.previous,'shot eye and aim remain stationary while the actor moves');
          }else{
            if(view.id)assert.ok(tick-view.changed>=120,'no rapid camera cuts');
            view.id=shot.id;view.changed=tick;view.previous=pose.slice();view.seen.add(shot.id);
          }
        }
        step(8);
      }
      for(const view of views)assert.ok(view.seen.size>=4);
    }finally{game.destroy();}
  }
});

test('the slalom looks back through the arch even when a display frame crosses the next departure',()=>{
  const {game,step,view}=courtyardInputs(.96);
  try{
    const initial=game.start(),{draw}=fixture(initial);
    const frame=()=>({...game.getState(),openingActivity:view()});
    step(16);draw(frame(),'auto',true);
    step(200);
    const next=frame(),{actor,openingActivity}=next;
    assert.equal(openingActivity.last.name,'Revive slalom');
    assert.notEqual(openingActivity.name,openingActivity.last.name);
    const shot=draw(next,'auto',true);
    assert.equal(shot.id,'court/3');
    assert.ok((shot.eye.z-actor.z)*actor.lookZ>0,'the north-facing actor has live deck between the body and the camera');
    assert.ok(clearCameraSight(next.map,shot.eye,{x:actor.x,y:actor.y-16,z:actor.z}));
  }finally{game.destroy();}
});

test('opening borrows a fresh automatic camera and restores saved free and cinematic lenses',()=>{
  for(const mode of ['free','director']){
    const lens=createCameraViewState(mode);
    lens.setZoom(2);
    lens.setCinematic(true,true);
    assert.equal(lens.view,'director');assert.equal(lens.zoom,1);
    lens.setZoom(.4);lens.setCinematic(true,true);assert.equal(lens.zoom,.4);
    lens.setCinematic(false);
    assert.equal(lens.zoom,2);assert.equal(lens.view,mode);
  }
});

test('authored fixed, rail and path stations use the map tick, retain lock and ignore player position',()=>{
  const a={tick:0,eye:[20,30,400],target:[20,90,0]},b={tick:60,eye:[80,90,400],target:[80,150,0]};
  const c={tick:120,eye:[200,90,600],target:[200,180,100]};
  const map={id:'test',spawn:[0,0],cameras:[
    {id:'lock',name:'Lock',frames:[a]},
    {id:'rail',name:'Rail',frames:[a,b]},
    {id:'path',name:'Path',frames:[a,b,c],adjustable:true},
    {id:'broken',name:'Broken',frames:[b,a]}]};
  const state={map,actor:{x:0,y:100,z:0},mapTick:30},before=structuredClone(state);
  const {camera,center,draw,cinema}=fixture(state);
  assert.equal(cinema.has('broken'),false);
  draw(state,'lock');cinema.orbit(-25,13);
  draw({...state,actor:{x:-500,y:80,z:12}},'lock');
  assert.deepEqual(camera.position.toArray(),[20,-30,400]);
  draw(state,'rail');
  assert.deepEqual(camera.position.toArray(),[50,-60,400]);
  assert.deepEqual(center.toArray(),[50,-120,0]);
  draw({...state,mapTick:60},'path');
  assert.deepEqual(camera.position.toArray(),[80,-90,400]);
  draw({...state,mapTick:90},'path');
  assert.deepEqual(camera.position.toArray(),[140,-90,500]);
  draw({...state,mapTick:150},'path');
  assert.deepEqual(camera.position.toArray(),[200,-90,600]);
  cinema.orbit(15,-5);draw({...state,mapTick:150},'path');
  assert.notDeepEqual(camera.position.toArray(),[200,-90,600]);
  assert.deepEqual(center.toArray(),[200,-180,100]);
  assert.deepEqual(state,before);
});

test('sight testing follows oblique slabs, slopes, open underpasses, cabinet solids and room rails',()=>{
  const eye={x:0,y:12,z:0},at={x:100,y:12,z:0};
  const clear=space=>clearCameraSight({space},eye,at);
  const p={minX:10,maxX:90,minZ:-35,maxZ:10,floor:0,thickness:4};
  assert.equal(clear({plates:[p]}),true);
  assert.equal(clear({plates:[{...p,gradeX:20}]}),false);
  const corner={...p,floor:10,corners:[[10,-35],[20,-1],[80,-1],[90,-35]]};
  assert.equal(clear({plates:[corner]}),true);
  assert.equal(clear({plates:[{...corner,corners:[[10,-35],[20,2],[80,2],[90,-35]]}]}),false);
  const solid={x:50,z:0,halfWidth:1,halfDepth:2,top:4,bottom:16};
  assert.equal(clear({solids:[solid]}),false);
  assert.equal(clear({solids:[{...solid,bottom:9}]}),true);
  const room={floor:30,barriers:[{from:{x:20,z:-16},to:{x:63,z:24}}]};
  assert.equal(clearCameraSight({room},eye,at),false);
});

test('the automatic view holds a level sightline through a low opening and fits the whole sphere',()=>{
  const floor={id:'deck',minX:-640,maxX:640,minZ:-640,maxZ:640,floor:430,thickness:12};
  const ceiling={...floor,id:'overpass',floor:391,thickness:7};
  const wall={x:0,z:0,halfWidth:240,halfDepth:240,top:390,bottom:430};
  const walls=[{...wall,x:-300},{...wall,x:300},{...wall,z:300},{...wall,z:-300}];
  const state={map:{id:'passage',spawn:[0,430],space:{plates:[floor,ceiling],solids:walls}},actor:{x:0,y:430,z:0}};
  for(const aspect of [390/844,16/9]){
    const {draw,camera}=fixture(state,aspect);
    const shot=draw(state);
    assert.equal(shot.id,'passage');
    assert.equal(shot.eye.y,414);
    assert.ok(clearCameraSight(state.map,shot.eye,{x:0,y:414,z:0}));
    const body=new T.Vector3(0,-414,0).applyMatrix4(camera.matrixWorldInverse);
    for(const i of [0,5])assert.ok(-body.z>=16*Math.hypot(1,camera.projectionMatrix.elements[i]));
    assert.equal(draw(state),shot);
  }
});

test('gallery shots proceed from the closest framing to the widest and keep their saved ids',()=>{
  const game=createPlateGame(null);
  try{
    const state=game.start(),{cinema}=fixture(state);
    const p=state.map.space.plates.find(p=>p.id==='west-cabinet-gallery');
    cinema.observe({x:(p.minX+p.maxX)/2,y:p.floor,z:(p.minZ+p.maxZ)/2});
    const shots=cinema.choices('auto').filter(s=>s.id.startsWith('gallery/'));
    assert.deepEqual(shots.map(s=>s.id),['gallery/0','gallery/2','gallery/1']);
    const lengths=shots.map(({eye,target})=>Math.hypot(eye.x-target.x,eye.y-target.y,eye.z-target.z));
    assert.deepEqual(lengths,lengths.slice().sort((a,b)=>a-b));
  }finally{game.destroy();}
});

test('zones offer ordered viewpoints and a recoverable cross-zone shot without a global camera scan',()=>{
  const p={id:'ridge/one',minX:0,maxX:900,minZ:0,maxZ:100,floor:100};
  const q={...p,id:'spire',minX:920,maxX:1020};
  const state={map:{id:'ridge',spawn:[50,100],space:{plates:[p,q]}},actor:{x:155,y:100,z:50}};
  const {camera,draw,cinema}=fixture(state);
  draw(state);
  const choices=cinema.choices('auto').filter(s=>s.id.startsWith('plate/'));
  assert.equal(choices.length,6);
  const dist=({eye,target})=>Math.hypot(eye.x-target.x,eye.y-target.y,eye.z-target.z);
  assert.deepEqual(choices.map(dist),choices.map(dist).sort((a,b)=>a-b));
  const remote=choices.find(s=>s.name==='From spire');
  assert.ok(remote);
  draw(state,remote.id);
  const origin=camera.position.toArray();
  const other=fixture(state);
  const moved={...state,actor:{x:955,y:100,z:80}};
  other.draw(moved);
  assert.ok(other.cinema.has(remote.id));
  other.draw(moved,remote.id);
  assert.deepEqual(other.camera.position.toArray(),origin);
  assert.equal(other.cinema.has('plate/removed/0/0/0'),false);
  assert.equal(other.cinema.has({}),false);
});

test('fixed stations recover the same neighbour and ramp grade after courtyard tiles unload',async t=>{
  let reads=0;
  const game=createPlateGame(null,{readTerrainTile:async id=>{
    reads++;
    return JSON.parse(readFileSync(new URL('..'+TERRAIN_CHUNKS[id].url,import.meta.url)));
  }});
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  async function visit(x){
    game.placeActor({x,y:430,z:6730},{arrival:true});
    await new Promise(resolve=>setImmediate(resolve));
    game.step();
    return game.getState();
  }
  const origin=await visit(-5057),view=fixture(origin);
  view.draw(origin);
  const neighbour=view.cinema.choices().find(s=>s.name==='From hollow-K3-PORT_C2-x-1');
  assert.ok(neighbour);
  const ramp=view.draw(origin,'plate/quarry-descent/0/0/0');
  assert.equal(ramp.id,'plate/quarry-descent/0/0/0');
  const away=await visit(2000),restored=fixture(away),before=reads;
  for(const id of ['hollow-K3-PORT_C2-x-1','quarry-descent']){
    assert.ok(origin.map.space.plates.some(p=>p.id===id));
    assert.ok(!away.map.space.plates.some(p=>p.id===id));
  }
  for(const saved of [neighbour,ramp]){
    assert.ok(restored.cinema.has(saved.id));
    const shot=restored.draw(away,saved.id);
    assert.equal(shot.id,saved.id);
    assert.deepEqual(shot.eye,saved.eye);
    assert.deepEqual(shot.target,saved.target);
  }
  assert.equal(reads,before);
});

test('forced cuts cover the approaching deck or passage through real zone crossings',t=>{
  for(const id of ['creator-edge-promenade','mountain-window-floor','undercourt-back-bank']){
    const across=id==='undercourt-back-bank';
    const game=createPlateGame(null,{cameraBasis:()=>across?{rightX:BASIS_SCALE,rightZ:0}:{rightX:0,rightZ:BASIS_SCALE}});
    t.after(()=>game.destroy());
    const initial=game.start({mode:'play'}),p=initial.map.space.plates.find(p=>p.id===id);
    const x=across?p.minX:(p.minX+p.maxX)/2,z=across?(p.minZ+p.maxZ)/2:p.minZ;
    game.placeActor({x,y:p.floor,z},{arrival:true});
    game.step();game.press('right');
    const views=[16/9,390/844].map(aspect=>({...fixture(initial,aspect),cuts:0}));
    const end=across?p.maxX:p.maxZ;
    for(let i=0;i<1600;i++){
      const state=game.getState();
      state.actor=pixelPose(state.actor);
      const {x,y,z}=state.actor,distance=across?x:z;
      if(distance>end)break;
      assert.equal(y,p.floor);
      for(const view of views){
        const shot=view.draw(state);
        assertVisible(view.camera,state.actor);
        assert.ok(clearCameraSight(state.map,shot.eye,{x,y:y-16,z}));
        if(id==='mountain-window-floor')assert.notEqual(shot.id,'passage','clear deck angles span the window');
        if(shot===view.previous)continue;
        if(view.previous){
          assert.ok(distance-view.start>=32,id+' holds for a whole avatar diameter');
          view.cuts++;
        }
        view.start=distance;view.previous=shot;
      }
      game.step();
    }
    const finish=game.getState().actor;
    assert.ok((across?finish.x:finish.z)>end,id+' traverses the entire deck');
    for(const view of views)assert.ok(view.cuts>=2,id+' traverses several stations');
  }
});

test('uphill exits keep a framed camera through solid overlaps and rounded tunnel seams',t=>{
  for(const [id,x,z,rightX,rightZ,ticks] of [
    ['basin-panel-1-1',-10028.5,-13525,0,-BASIS_SCALE,155],
    ['nook-split-mountain-horn-1-2',-3482,-6590,43,-1023,370]
  ]){
    const game=createPlateGame(null,{cameraBasis:()=>({rightX,rightZ})});
    t.after(()=>game.destroy());
    const initial=game.start({mode:'play'}),p=initial.map.space.plates.find(p=>p.id===id);
    game.placeActor({x,y:plateFloorAt(p,x,z),z},{arrival:true});
    game.step();game.press('right');
    const views=[16/9,390/844].map(aspect=>fixture(initial,aspect));
    for(let i=0;i<ticks;i++){
      game.step();
      const state=game.getState();
      state.actor=pixelPose(state.actor);
      const {actor}=state,at={x:actor.x,y:actor.y-16,z:actor.z};
      assert.equal(actor.grounded,true);
      for(const view of views){
        const shot=view.draw(state);
        assertVisible(view.camera,actor);
        if(clearCameraSight(state.map,at,at)){
          assert.ok(clearCameraSight(state.map,shot.eye,at));
        }else{
          // The basin trace starts inside a rim wall. No visible centre
          // ray exists inside the wall. Avoid picking a new blind angle.
          assert.equal(id,'basin-panel-1-1');
          if(view.previous)assert.equal(shot,view.previous);
        }
        if(shot===view.previous)continue;
        if(view.previous)assert.ok(view.z-actor.z>=32,id+' crosses the seam without a reverse cut');
        view.z=actor.z;view.previous=shot;
      }
    }
    for(const view of views)assert.ok(view.z<z-32);
  }
});

test('generated stations clear real obstructions without moving the aim or changing the lens',t=>{
  const game=createPlateGame(null);
  t.after(()=>game.destroy());
  const state=game.start({mode:'play'});
  for(const [plate,x,z] of [['ai-district',5790,3620],['peer',824,446]]){
    const id='plate/'+plate+'/0/0/3',at={x,y:414,z},old={x:x-400,y:-532,z:z+405};
    assert.equal(clearCameraSight(state.map,old,at),false);
    assert.equal(clearCameraSight(state.map,old,old),plate!=='ai-district');
    const view=fixture(state,390/844),subject={...state,actor:{x,y:430,z,grounded:true}};
    view.cinema.observe(subject.actor);
    const choice=view.cinema.choices('auto').find(s=>s.id===id);
    const shot=view.draw(subject,id);
    assert.equal(shot.id,id);
    assert.deepEqual(shot.eye,choice.eye);
    assert.deepEqual(shot.target,{x,y:382,z});
    assert.equal(shot.eye.y,old.y);
    assert.equal((shot.eye.x-x)**2+(shot.eye.z-z)**2,400**2+405**2);
    assert.ok(clearCameraSight(state.map,shot.eye,at));
    assertVisible(view.camera,subject.actor);
    assert.deepEqual(fixture(state).draw(state,id).eye,shot.eye,'remote remount retains the corrected station');
    const frames=[{tick:0,eye:[old.x,old.y,old.z],target:[x,382,z]}];
    const authored={...state,map:{...state.map,cameras:[{id:'locked',name:'Locked',frames}]}};
    assert.deepEqual(fixture(authored).draw(authored,'locked').eye,old,'authored locks are never relocated');
  }
});

test('ordinary diagonal departures hold through cabinet edges and the level shelf after a ramp',t=>{
  for(const [deviceId,heading,ticks,crossingX] of [
    ['subgame-0',14,190,516],['backup-strats-card',14,325,514],['backup-strats-card',13,350,371],['subgame-2',15,360,1132]
  ]){
    const angle=heading*Math.PI/8;
    const basis={rightX:Math.round(BASIS_SCALE*Math.cos(angle)),rightZ:Math.round(BASIS_SCALE*Math.sin(angle))};
    const game=createPlateGame(null,{cameraBasis:()=>basis});
    t.after(()=>game.destroy());
    const initial=game.start({mode:'play',deviceId});
    const views=[16/9,390/844].map(aspect=>fixture(initial,aspect));
    game.press('right');
    for(let tick=0;tick<ticks;tick++){
      if(heading===13 && tick===100)game.press('jump');
      if(heading===13 && tick===109)game.press('jump',false);
      const state=game.getState();
      state.actor=pixelPose(state.actor);
      const {x,y,z}=state.actor;
      for(const view of views){
        const shot=view.draw(state);
        assertVisible(view.camera,state.actor);
        assert.ok(clearCameraSight(state.map,shot.eye,{x,y:y-16,z}));
        if(shot===view.previous)continue;
        if(view.previous)assert.ok(tick-view.changed>14,deviceId+' cuts too soon at '+tick);
        view.previous=shot;view.changed=tick;
      }
      game.step();
    }
    assert.ok(game.getState().actor.x>=crossingX,deviceId+' reached the crossing');
  }
});
