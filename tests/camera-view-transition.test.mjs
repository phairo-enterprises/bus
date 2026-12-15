import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {createPlateRenderer} from '../plate/plate-render.js';
import {createFallbackRenderer} from '../plate/render-fallback.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {avatarScreenFootprint,cameraBasis,createCameraViewState,createFollowCameraHeight} from '../plate/plate-camera.js';
import {eyeHeading,eyeManeuvers} from '../plate/avatar-eye.js';

const three=createRequire(import.meta.url)('../vendor/three-r128.min.js');

test('hand-set world zoom heights survive reloading and interpolate through untouched stops',()=>{
  const rows=new Map(),storage={getItem:k=>rows.get(k)??null,setItem:(k,v)=>rows.set(k,v)};
  const heights=createFollowCameraHeight(storage);
  assert.equal(heights.level,false);
  heights.setLevel(true);
  assert.equal(heights.at(.5),0);
  assert.ok(heights.set('follow',.5,-100) && heights.set('wide',.56,25));
  assert.ok(heights.set('close',Number.EPSILON,-50));
  const restored=createFollowCameraHeight(storage);
  assert.equal(restored.level,true);
  assert.equal(restored.sightline,'level');
  assert.ok(restored.setSightline('shoulder'));
  assert.equal(restored.level,false);
  assert.equal(createFollowCameraHeight(storage).sightline,'shoulder');
  assert.equal(restored.setSightline('unknown'),false);
  assert.equal(restored.at(.5),-100);assert.equal(restored.at(.56),25);
  assert.equal(restored.at(.65),0);assert.equal(restored.at(Number.EPSILON),-50);
  assert.ok(Math.abs(restored.at(Math.sqrt(.5*.56))+37.5)<1e-8);
  for(const mode of ['director','free','first']){
    assert.equal(restored.set(mode,.5,-50),false);
    assert.equal(restored.orbitPitch(mode,.5,.3,200,44),.3);
  }
  for(const mode of ['follow','close','wide']){
    assert.ok(restored.orbitPitch(mode,.5,.3,200,44)<.3);
    assert.equal(restored.orbitPitch(mode,5,.3,200,44),.3);
  }
  assert.equal(restored.set('follow',5,-100),false);
  assert.equal(restored.set('follow',.5,NaN),false);
});

test('manual eye drives forward, each cinematic maneuver turns the body and returns the first-person lens',()=>{
  const game=createPlateGame(null);
  game.start({mode:'play'});
  const original=game.getState().actor;
  game.turnAvatar(50,-80,.38);
  const turned=game.getState().actor,basis=game.eyeBasis();
  assert.notEqual(eyeHeading(turned),eyeHeading(original));
  assert.equal(turned.lookPitch,.48);
  assert.equal(turned.lookRoll,.38);
  game.press('forward',true);
  game.step(50);
  game.press('forward',false);
  const moved=game.getState().actor;
  assert.ok((moved.x-turned.x)*basis.rightZ-(moved.z-turned.z)*basis.rightX>0);
  assert.equal(eyeHeading(moved),eyeHeading(turned));
  const lens=createCameraViewState('first');
  for(const [id,,axis,sign] of eyeManeuvers){
    assert.equal(game.eyeManeuver(id),true);
    lens.setCinematic(game.getState().actor.eyeManeuver);
    assert.equal(lens.view,'director');
    assert.equal(lens.zoom,1);
    assert.equal(game.eyeManeuver(id),false);
    const before=game.getState().actor[axis];
    game.step(36);
    assert.ok(Math.abs(Math.cos(game.getState().actor[axis]-before)+1)<1e-10);
    assert.equal(Math.sign(game.getState().actor[axis]-before),sign);
    game.step(36);
    const after=game.getState().actor;
    assert.equal(after.eyeManeuver,false);
    assert.ok(Math.abs(Math.cos(after[axis]-before)-1)<1e-10);
    lens.setCinematic(after.eyeManeuver);
    assert.equal(lens.view,'first');
    assert.equal(lens.zoom,5);
  }
  const at=game.getState().actor;
  game.placeActor({...at,lookPitch:Math.PI},{arrival:true});
  game.press('forward',true);game.step(50);
  const inverted=game.getState().actor;
  assert.ok((inverted.x-at.x)*basis.rightZ-(inverted.z-at.z)*basis.rightX<0,
    'forward keeps following the eye on the far side of a pitch flip');
  game.destroy();
});

// Exercise the two renderer entry points and their actual wheel listeners.
// The graphics contexts only need to support initialization for this test.
for(const [name,createRenderer] of [['WebGL',createPlateRenderer],['Canvas',createFallbackRenderer]]){
  test(name+' leaves first person on zoom out and restores the eye endpoint on return',t=>{
    const doc={createElement:()=>Object.assign(new EventTarget(),{style:{},setAttribute(){},replaceChildren(){},getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){},drawImage(){}})})};
    const canvas=Object.assign(doc.createElement(),{ownerDocument:doc,after(){},clientHeight:600,
      getBoundingClientRect:()=>({left:0,top:0,width:800,height:600})});
    const gl={MAX_VIEWPORT_DIMS:1,MAX_RENDERBUFFER_SIZE:2,getParameter:key=>key===1?[8192,8192]:8192};
    const engine={...three,WebGLRenderer:class {
      capabilities={isWebGL2:true};
      getContext(){return gl;}
    },TextureLoader:class {load(){return new three.Texture();}}};
    const saved=new Map([['max.plate.camera.v1',JSON.stringify({mode:'first'})]]);
    const storage={getItem:key=>saved.get(key)??null,setItem:(key,value)=>saved.set(key,value)};
    for(const [key,value] of Object.entries({THREE:engine,document:doc,window:new EventTarget(),localStorage:storage})){
      const previous=Object.getOwnPropertyDescriptor(globalThis,key);
      Object.defineProperty(globalThis,key,{value,configurable:true});
      t.after(()=>previous?Object.defineProperty(globalThis,key,previous):delete globalThis[key]);
    }
    const turns=[];
    let scopeOpen=false,scopePower=2;
    let smooth=false;
    const captured=[],lookStrip=Object.assign(new EventTarget(),{setPointerCapture:id=>captured.push(id)});
    let blocked=false;
    const renderer=createRenderer(canvas,{lookStrip,canControl:()=>!blocked,cameraSmoothing:()=>smooth,turnAvatar:(...angles)=>{turns.push(angles);return true;},
      zoomControl:{read:()=>scopeOpen?scopePower:renderer.viewState().zoom,
        set:value=>{if(scopeOpen)scopePower=value;else renderer.setZoom(value);}}});
    const check=(view,zoom)=>{
      const state=renderer.viewState();
      assert.equal(state.view,view);
      assert.equal(state.zoom,zoom);
    };
    check('first',5);
    const atStart=renderer.cameraInputRevision;
    renderer.setZoom(6);renderer.orbit(0,0);
    assert.equal(renderer.cameraInputRevision,atStart);
    renderer.setView('free');renderer.setZoom(2);renderer.setView('first');check('first',5);
    canvas.dispatchEvent(Object.assign(new Event('wheel',{cancelable:true}),{deltaMode:0,deltaY:100}));
    const backed=renderer.viewState().zoom;
    assert.ok(backed<5 && backed>1);
    check('follow',backed);
    assert.equal(JSON.parse(storage.getItem('max.plate.camera.v1')).mode,'follow');
    renderer.setView('free');renderer.setZoom(3);renderer.setView('follow');check('follow',backed);
    renderer.setZoom(5);check('follow',5);
    renderer.setZoom(.25);check('follow',.25);
    renderer.setView('first');check('first',5);
    renderer.setZoom(Infinity);check('first',5);
    renderer.setZoom(.25);check('follow',.25);
    function pointer(type,button,x,y,shiftKey=false){
      canvas.dispatchEvent(Object.assign(new Event(type),{pointerType:'mouse',pointerId:1,button,clientX:x,clientY:y,shiftKey}));
    }
    function drag(button,shiftKey=false){
      pointer('pointerdown',button,480,300,shiftKey);
      pointer('pointermove',button,400,380,shiftKey);
      pointer('pointerup',button,400,380,shiftKey);
    }
    const beforeDrag=renderer.cameraInputRevision;
    drag(0);
    assert.equal(renderer.cameraInputRevision,beforeDrag+1);
    assert.deepEqual(turns.pop(),[-80,80,0]);
    function touch(surface,type,x,y,pointerId=7,pointerType='touch'){
      surface.dispatchEvent(Object.assign(new Event(type),{pointerType,pointerId,button:0,clientX:x,clientY:y}));
    }
    // Contact can start on the map, in either corner, or in the scene.
    for(const x of [1,400,799]){
      touch(lookStrip,'pointerdown',x,648);
      touch(lookStrip,'pointermove',x-18,568);
      touch(lookStrip,'pointerup',x-18,568);
      assert.deepEqual(turns.pop(),[-18,-80,0]);
    }
    assert.deepEqual(captured,[7,7,7]);
    touch(canvas,'pointerdown',400,570);
    touch(canvas,'pointermove',418,650);
    touch(canvas,'pointerup',418,650);
    assert.deepEqual(turns.pop(),[18,80,0]);
    for(const end of ['pointercancel','lostpointercapture','blur']){
      touch(lookStrip,'pointerdown',100,630);
      if(end==='blur')window.dispatchEvent(new Event('blur'));
      else touch(lookStrip,end,100,630);
      touch(lookStrip,'pointermove',150,560);
      assert.equal(turns.length,0);
    }
    blocked=true;
    touch(lookStrip,'pointerdown',28,610);
    blocked=false;
    touch(lookStrip,'pointermove',80,620);
    assert.equal(turns.length,0,'a blocked touch cannot acquire the strip halfway through');
    blocked=true;
    touch(lookStrip,'pointerdown',28,610,8,'mouse');
    blocked=false;
    touch(lookStrip,'pointermove',80,620,8,'mouse');
    touch(lookStrip,'pointerup',80,620,8,'mouse');
    assert.equal(turns.length,0,'the same gate applies to a mouse');
    touch(lookStrip,'pointerdown',28,610,8,'mouse');
    touch(lookStrip,'pointermove',80,620,8,'mouse');
    touch(lookStrip,'pointerup',80,620,8,'mouse');
    assert.deepEqual(turns.pop(),[52,10,0],'enabled mouse drags steer across the map');
    assert.equal(turns.length,0);
    const zoomBefore=renderer.viewState().zoom;
    touch(lookStrip,'pointerdown',110,660);
    touch(canvas,'pointerdown',110,560,9);
    touch(lookStrip,'pointermove',110,610);
    assert.equal(renderer.viewState().zoom,zoomBefore/2);
    touch(canvas,'pointerup',110,560,9);
    touch(lookStrip,'pointerup',110,610);
    assert.equal(turns.length,0);
    renderer.setZoom(zoomBefore);
    renderer.setView('director');
    const original=renderer.viewAngles().slice(1,3);
    drag(0);assert.equal(turns.length,0);
    assert.notDeepEqual(renderer.viewAngles().slice(1,3),original);
    const station=renderer.viewAngles().slice(1,3);
    drag(2);assert.deepEqual(turns.pop(),[-80,80,0]);
    drag(2,true);assert.deepEqual(turns.pop(),[0,0,Math.PI/2]);
    assert.deepEqual(renderer.viewAngles().slice(1,3),station);

    checkFollowHeights(renderer,canvas);
    checkFollowRegistration(renderer,canvas,name,t);
    checkPixelSteps(renderer,canvas,enabled=>{smooth=enabled;});
    scopeOpen=true;
    const worldZoom=renderer.viewState().zoom;
    canvas.dispatchEvent(Object.assign(new Event('wheel',{cancelable:true}),{deltaMode:0,deltaY:-100}));
    assert.ok(scopePower>2);
    assert.equal(renderer.viewState().zoom,worldZoom);
  });
}

function checkFollowRegistration(renderer,canvas,name,t){
  const actor={x:20,y:0,z:50,lookX:0,lookZ:1,lookPitch:0,lookRoll:0,facing:1};
  const map={id:'screen-registration',space:{floor:0},spawn:[20,0],platforms:[]};
  const state={mapId:map.id,map,actor,mode:'play',tick:0,devices:[],arrival:3};
  const center=new three.Vector3(actor.x,16-actor.y,actor.z);
  const crown=center.clone();crown.y+=16;
  const observed=new Error('captured optical pose');
  function pose(zoom,pitch=0,roll=0,yaw=0){
    renderer.setZoom(zoom);
    actor.lookPitch=pitch;actor.lookRoll=roll;
    actor.lookX=Math.sin(yaw);actor.lookZ=Math.cos(yaw);
    let lens;
    assert.throws(()=>renderer.draw(state,{reducedMotion:true,observeCabinet(_s,c){
      lens=c.clone();throw observed;
    }}),error=>error===observed);
    lens.updateMatrixWorld();
    const at=center.clone().project(lens),forward=lens.getWorldDirection(new three.Vector3());
    return {at,position:lens.position,forward,lens};
  }
  let maxDrift=0,maxAimError=0;
  for(const width of [1440,390]){
    canvas.clientWidth=width;
    for(const sightline of ['elevated','level','shoulder']){
      renderer.setView('follow');renderer.setSightline(sightline);
      assert.equal(renderer.viewState().sightline,sightline);
      for(const zoom of [3,2,1,.5,.25,.05,.001]){
        if(sightline==='elevated'){renderer.setZoom(zoom);renderer.setCameraHeight(0);}
        const neutral=pose(zoom);
        if(sightline==='elevated' && zoom>=.25){
          // The ordinary follow rig frames the body at 72% of the full
          // viewport. Inside the close stop the lens dollies about the crown.
          const portrait=width/canvas.clientHeight<.85;
          const arm=name==='WebGL'?Math.max(376,255/(width/canvas.clientHeight))-(portrait?84:64):325;
          const fov=name==='WebGL'?(portrait?58:46):52;
          const lift=zoom<=1?.44*arm*Math.tan(fov*Math.PI/360):name==='WebGL'?44:31;
          const travel=zoom>1?(5/zoom-1)/4:1/zoom;
          const height=zoom>1?16+(lift-16)*travel:lift*travel;
          const expected=-height/(arm*travel*Math.tan(fov*Math.PI/360));
          assert.ok(Math.abs(neutral.at.y-expected)<1e-8,`neutral registration at ${width}px ${zoom}×`);
          if(zoom===1)assert.ok(Math.abs((1-neutral.at.y)/2-.72)<1e-8);
        }
        for(const [pitch,roll,yaw] of [[.54,0,1.1],[-.9,.6,-2],[Math.PI/2,1.4,.8],[-Math.PI/2,-.4,.3],[Math.PI,.75,-.7]]){
          const shot=pose(zoom,pitch,roll,yaw);
          maxDrift=Math.max(maxDrift,Math.abs(shot.at.y-neutral.at.y)*canvas.clientHeight/2);
          // In the overview the visible volume can require a longer dolly
          // at a new pitch. The shoulder line stays at its physical offset.
          const tolerance=sightline==='shoulder' && zoom<.25 ? 1/canvas.clientHeight : 1e-7;
          assert.ok(Math.abs(shot.at.y-neutral.at.y)<tolerance,
            `${sightline} ${width}px ${zoom}× pitch ${pitch}: y ${shot.at.y} vs ${neutral.at.y}`);
          if(sightline==='shoulder'){
            const outer=zoom>1?(5/zoom-1)/4:1;
            const shoulder=center.clone().add(new three.Vector3(18*outer,4*outer+16*(1-outer),0).applyQuaternion(shot.lens.quaternion));
            const aim=new three.Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
            maxAimError=Math.max(maxAimError,shot.forward.distanceTo(aim));
            assert.ok(shot.forward.distanceTo(aim)<1e-7);
            assert.ok(shoulder.sub(shot.position).cross(shot.forward).length()<1e-7,'optical ray intersects the physical shoulder rail');
          }
        }
      }
      for(const pitch of [0,1,-1,Math.PI/2]){
        assert.ok(pose(4.99999,pitch,.8,1).position.distanceTo(crown)<.002);
        assert.ok(pose(5,pitch,.8,1).position.distanceTo(crown)<1e-8);
      }
      for(const zoom of [4.4,4.75,4.99,4.99999]){
        const neutral=pose(zoom).lens;
        const reference=avatarScreenFootprint(neutral,center,1,1);
        for(const pitch of [0,-1.35,.75]){
          const surveyed=cameraBasis(pose(zoom,pitch).lens).neutralShell;
          assert.ok(surveyed?.length>=3,'first pullback reveals an aperture');
          for(const axis of [0,1])for(const edge of [Math.min,Math.max]){
            const expected=edge(...reference.map(point=>point[axis]));
            const observed=edge(...surveyed.map(point=>point[axis]));
            assert.ok(Math.abs(observed-expected)*Math.max(width,canvas.clientHeight)<.01,
              `${sightline} ${width}px ${zoom}x pitch ${pitch}: aperture moved from its neutral registration`);
          }
        }
      }
    }
  }
  const barrel={x:6,height:20,z:-2};
  state.equipment={barrel};
  const delta=new three.Vector3(barrel.x,barrel.height-32,barrel.z);
  for(const sightline of ['elevated','shoulder']){
    renderer.setView('follow');renderer.setSightline(sightline);
    for(const zoom of [.05,.9,1,1.01,2.33,4,4.999,5]){
      renderer.setNearEndpoint('head');
      const head=pose(zoom,.32,-.13,.72);
      renderer.setNearEndpoint('barrel');
      const gun=pose(zoom,.32,-.13,.72);
      const weight=Math.max(0,1-(5/zoom-1)/4);
      const expected=head.position.clone().addScaledVector(delta,weight);
      assert.ok(gun.position.distanceTo(expected)<1e-7,sightline+' '+zoom);
      assert.ok(gun.forward.distanceTo(head.forward)<1e-8,'endpoint choice preserves the eye direction');
    }
    const full=pose(5).position;
    renderer.setView('first');
    assert.ok(full.distanceTo(pose(5).position)<1e-9);
    assert.ok(full.distanceTo(crown.clone().add(delta))<1e-9);
    renderer.setNearEndpoint('head');
  }
  renderer.setSightline('elevated');
  t.diagnostic(`${name}: maximum measured vertical drift ${maxDrift.toExponential(2)} CSS px; shoulder aiming-direction error ${maxAimError.toExponential(2)}`);
}

// Stop each real renderer at its public optical-camera observation callback.
// The input, stage entry, orbit, aim, projection and clipping all run normally.
function checkFollowHeights(renderer,canvas){
  canvas.clientWidth=800;
  const actor={x:20,y:0,z:50,lookX:0,lookZ:1,lookPitch:0,lookRoll:0,facing:1};
  const map={id:'height-probe',space:{floor:0},spawn:[20,0],platforms:[]};
  const state={mapId:map.id,map,actor,mode:'play',tick:0,devices:[],arrival:2};
  const observed=new Error('captured optical pose');
  function pose(zoom,height){
    renderer.setZoom(zoom);
    if(height!==undefined)renderer.setCameraHeight(height);
    let camera;
    assert.throws(()=>renderer.draw(state,{reducedMotion:true,observeCabinet(_s,c){
      camera=c.clone();throw observed;
    }}),error=>error===observed);
    const aim=camera.getWorldDirection(new three.Vector3());
    return {pos:camera.position,aim};
  }
  renderer.setView('follow');
  const neutral=pose(1),low=pose(1,-100),raised=pose(1,25);
  assert.ok(Math.abs(low.pos.y-16)<1e-9);
  assert.ok(raised.pos.y>neutral.pos.y && low.aim.y>neutral.aim.y && raised.aim.y<neutral.aim.y);
  assert.deepEqual(pose(1,0),neutral);
  pose(.5,-100);const highAgain=pose(1,25);
  assert.deepEqual(highAgain,raised);
  assert.deepEqual(pose(.5),pose(.5,-100));
  assert.equal(renderer.viewState().cameraHeight,-100);
  assert.deepEqual(pose(1),raised);
  for(const mode of ['close','wide']){
    renderer.setView(mode);
    assert.ok(Math.abs(pose(1,-100).pos.y-16)<1e-9);
    assert.ok(pose(1,25).pos.y>pose(1,0).pos.y);
  }
  renderer.setView('follow');
  const lowDelta=pose(1,-100).pos.clone().sub(pose(1,0).pos);
  actor.y=-50;state.tick++;
  assert.ok(pose(1,-100).pos.clone().sub(pose(1,0).pos).distanceTo(lowDelta)<1e-9);
  const body={...actor};
  const crown=new three.Vector3(actor.x,32-actor.y,actor.z);
  const eye=pose(5);assert.ok(eye.pos.distanceTo(crown)<1e-9);
  assert.ok(Math.abs(eye.aim.y)<1e-12);
  renderer.setView('first');
  const first=pose(5);
  assert.ok(first.pos.distanceTo(eye.pos)<1e-9 && first.aim.distanceTo(eye.aim)<1e-9);
  assert.ok(pose(4.99999).pos.distanceTo(crown)<.001);
  renderer.setLevelFollow(true);
  assert.equal(renderer.viewState().levelFollow,true);
  for(const zoom of [4.5,2,1,.5,.25]){
    const level=pose(zoom);
    assert.ok(Math.abs(level.pos.y-crown.y)<1e-9);
    assert.ok(level.aim.distanceTo(new three.Vector3(0,0,1))<1e-9);
    assert.ok(level.pos.z<actor.z);
  }
  renderer.setLevelFollow(false);
  assert.ok(pose(1,0).pos.y>crown.y);
  assert.deepEqual(actor,body);
}

// Stop at the renderer's camera callback, after the real rail and clipping math.
function checkPixelSteps(renderer,canvas,setSmoothing){
  canvas.clientWidth=1000;
  const map={id:'pixel-probe',space:{floor:100},spawn:[20,100],platforms:[]};
  const actor={x:20,y:100,z:-1,lookX:0,lookZ:1,lookPitch:0,lookRoll:0,facing:1};
  const state={mapId:map.id,map,actor,mode:'play',tick:0,devices:[],arrival:4};
  const observed=new Error('measured');
  function frame(x,y,z){
    Object.assign(actor,{x,y,z});
    state.tick++;
    let eye,pose;
    assert.throws(()=>renderer.draw(state,{wakeMap:true,observeCabinet(view,camera){
      eye=camera.position.clone();pose=view.actor;throw observed;
    }}),error=>error===observed);
    assert.deepEqual([actor.x,actor.y,actor.z],[x,y,z]);
    assert.deepEqual([pose.x,pose.y,pose.z],[Math.floor(x),Math.floor(y),Math.floor(z)]);
    return eye;
  }
  for(const mode of ['follow','close','wide','first','free']){
    renderer.setView(mode);setSmoothing(false);
    const base=frame(20,100,-1);
    const fraction=4095/4096;
    assert.deepEqual(frame(20+fraction,100+fraction,-1+fraction),base,mode+' holds until crossing');
    const step=frame(21,99,0);
    assert.ok(step.sub(base).distanceTo(new three.Vector3(1,1,1))<1e-8,mode+' jumps without lag or compensation');
    assert.deepEqual(frame(20,100,-1),base);
    setSmoothing(true);
    const raw=frame(20.25,100.5,-.25);
    assert.ok(raw.sub(base).distanceTo(new three.Vector3(.25,-.5,.75))<1e-8,mode+' opt-in moves lens only');
    setSmoothing(false);
    assert.deepEqual(frame(20.25,100.5,-.25),base);
  }
}
