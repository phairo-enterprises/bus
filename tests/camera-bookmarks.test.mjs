import test from 'node:test';
import assert from 'node:assert/strict';
import {cameraModes,createCameraViewState,createFollowCameraHeight} from '../plate/plate-camera.js';
import {createObservationCamera} from '../plate/observation-camera.js';
import {replayDigest} from '../plate/replay-digest.js';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {openCameraBookmarks} from '../plate/camera-bookmarks.js';

function setup(){
  const rows=new Map(),notes=[],errors=[],writes=[];
  let page,field,submit,mode='idle',place=null,extra=null,blocked=false,quota=false,dropped=false;
  const localStorage={get length(){return rows.size;},key:i=>[...rows.keys()][i],getItem:id=>rows.get(id)??null,
    setItem(id,raw){if(quota)throw Error('Device full');if(!dropped)rows.set(id,raw);},removeItem(id){rows.delete(id);}};
  const doc={createElement:()=>Object.assign(new EventTarget(),{
    childElementCount:0,setAttribute(){},select(){},append(){this.childElementCount++;},remove(){}
  })};
  const deck={get pageId(){return field?null:page?.id;},get editingField(){return field;},
    openPage(next){page?.onClose();page=next;field=null;},
    openField(next,back,accept){field=next;submit=accept;},openApps(){page?.onClose();page=field=null;}};
  const keyboard=createFeatureKeyboard({ownerDocument:doc,append(){}},()=>deck,msg=>errors.push(msg));
  const actor={x:5,y:430,z:72,lookX:0,lookZ:1,lookPitch:0,lookRoll:0,facing:1};
  const state={actor,mapId:'backup-strats',mode:'play',arrival:1,map:{id:'backup-strats',space:{},worldLayout:{signature:'one'}}};
  const game={getState:()=>state,driving:{manual:true}};
  const world={watching:false,view:scene=>scene,live:()=>mode==='live',status:()=>({mode}),
    waitRooms:{place:()=>place,state:()=>({currentId:null})}};
  const observer=createObservationCamera();
  const lens=createCameraViewState('follow',observer.reset),height=createFollowCameraHeight({getItem(){return null;},setItem(){}});
  let yaw=.2,pitch=-.15,slot='auto',slots=[{id:'gallery'}];
  const renderer={
    viewState:()=>({view:lens.view,zoom:lens.zoom,cameraHeight:height.at(lens.zoom),slot,slots,modes:cameraModes,
      sightline:height.sightline,nearEndpoint:height.nearEndpoint}),
    viewAngles:()=>[lens.view,yaw,pitch,lens.zoom,slot,observer.revision,extra],
    get bookmarkMapId(){return state.mapId;},usesBodyLook:map=>!!(map.space||map.room),
    observerPose:()=>observer.pose(),restoreObserverPose:value=>observer.restorePose(value),
    restoreOrbitAngles(a,b){writes.push('orbit');yaw=a;pitch=b;},
    orbit(){assert.fail('Movement and drag controls must never be invoked');},
    cameraHeightAt:height.at,setCameraHeight:value=>height.set(lens.view,lens.zoom,value),
    setSightline:height.setSightline,setNearEndpoint:height.setNearEndpoint,setZoom:lens.setZoom
  };
  const switchView=(mode,station)=>{writes.push({mode,station});lens.select(mode);if(station)slot=station;};
  function open(){
    openCameraBookmarks({...keyboard.begin('Camera'),game,world,toast:m=>notes.push(m),returnTo3D:deck.openApps},
      {browser:{localStorage},renderer,back:deck.openApps,switchView,blocked:()=>blocked});
  }
  function command(id){const item=page?.items.find(i=>i.id===id);assert.ok(item,'Expected '+id+' on '+page?.id);return item.run;}
  function save(name='View'){open();command('save')();field.value=name;submit();}
  function pick(name='View'){
    open();const item=page.items.find(i=>i.id.startsWith('view-')&&i.label.startsWith(name+' · '));
    assert.ok(item,'Saved view '+name);item.run();return command('restore');
  }
  return {rows,game,world,actor,state,observer,lens,renderer,writes,notes,errors,open,save,pick,command,switchView,
    get page(){return page;},get field(){return field;},get submit(){return submit;},
    set slots(value){slots=value;},set mode(value){mode=value;},set place(value){place=value;},set extra(value){extra=value;},
    set blocked(value){blocked=value;},set quota(value){quota=value;},set dropped(value){dropped=value;}};
}

test('a mounted follow bookmark restores the compatible lens without writing the avatar pose',()=>{
  const f=setup();
  f.switchView('wide');f.lens.setZoom(1.6);
  f.renderer.setSightline('shoulder');f.renderer.setNearEndpoint('barrel');f.renderer.setCameraHeight(-50);
  f.save('Wide');const row=JSON.parse([...f.rows.values()][0]);
  assert.equal(row.basis,'eye');assert.deepEqual(row.look,[0,0,0]);assert.equal(row.lens.height,-50);
  f.actor.x+=101;f.actor.z-=6;f.renderer.setSightline('level');f.renderer.setCameraHeight(0);
  f.renderer.setNearEndpoint('head');f.switchView('first');
  const before={...f.actor};f.pick('Wide')();
  assert.deepEqual(f.actor,before);assert.equal(f.renderer.viewState().cameraHeight,-50);
  assert.deepEqual([f.lens.view,f.lens.zoom,f.renderer.viewState().sightline,f.renderer.viewState().nearEndpoint],
    ['wide',1.6,'shoulder','barrel']);assert.equal(f.page,null);assert.deepEqual(f.errors,[]);
});

test('replacing the layout, observer, role, or current eye rejects recall before changing lens or body',()=>{
  for(const change of [
    f=>f.state.map.worldLayout.signature='two',f=>f.state.map.waitRoom={id:'different'},
    f=>f.state.castMember='tangy',f=>f.world.activePlateId='other',f=>f.world.sharedPlateId='another',
    f=>f.extra={...f.actor},f=>f.actor.lookPitch=.4,f=>f.actor.lookRoll=-.4,f=>f.actor.lookX=.4,
    f=>f.blocked=true,f=>f.world.watching=true,f=>f.state.actor.eyeManeuver='moving',
    f=>f.state.terrainLoading=true,f=>f.mode='joining',f=>f.game.driving.manual=false
  ]){
    const f=setup();f.save();f.switchView('free');f.lens.setZoom(2);
    const run=f.pick();change(f);
    const before=structuredClone(f.state),writes=f.writes.length;
    run();
    assert.equal(f.writes.length,writes,change.toString());assert.deepEqual(f.state,before);
    assert.deepEqual([f.lens.view,f.lens.zoom],['free',2]);assert.equal(f.errors.length,1);
    assert.equal(f.page.id,'camera-bookmark');assert.equal(f.notes.length,0);
  }
});

test('retained place and secondary observer distinguish actual attachment without admitting a different place',()=>{
  const f=setup();f.mode='live';f.place='fixture A';f.extra={...f.actor,mapId:f.state.mapId};
  f.lens.setZoom(2);f.save();f.lens.setZoom(1);
  const restore=f.pick();
  f.place='fixture B';restore();assert.match(f.errors.at(-1),/scene/i);assert.equal(f.lens.zoom,1);
  f.place='fixture A';f.extra={...f.actor,x:17,mapId:f.state.mapId};restore();
  assert.match(f.errors.at(-1),/observer/i);assert.equal(f.lens.zoom,1);
  f.extra={...f.actor,mapId:f.state.mapId};restore();assert.equal(f.lens.zoom,2);
  assert.ok(![...f.rows.values()][0].includes('fixture A'));
});

test('free observer offsets round-trip by value and stay relative to the moved avatar',()=>{
  const f=setup();f.switchView('free');f.lens.setZoom(2.5);
  f.observer.orbit(127,-17);f.observer.pan(12,25);f.observer.fly(1,0,1,4);
  const saved=f.observer.pose(),copy={...saved};
  saved.x=1000;assert.deepEqual(f.observer.pose(),copy);
  f.save();f.switchView('close');f.actor.x+=21;f.actor.lookZ=-1;
  const moved={...f.actor};f.pick()();
  assert.deepEqual(f.observer.pose(),copy);assert.deepEqual(f.actor,moved);
  assert.deepEqual([f.lens.view,f.lens.zoom],['free',2.5]);
  assert.equal(f.errors.length,0);
  for(const bad of [null,{...copy,x:Infinity},{...copy,yaw:7},{...copy,pitch:-7},{...copy,z:undefined}]){
    const version=f.observer.revision;assert.equal(f.observer.restorePose(bad),false);
    assert.deepEqual(f.observer.pose(),copy);assert.equal(f.observer.revision,version);
  }
});

test('orbit recall uses exact lens angles without calling the avatar turn or inspecting a hologram',()=>{
  const f=setup();f.switchView('director','gallery');f.lens.setZoom(.32);
  f.renderer.restoreOrbitAngles(.25,-.42);f.save('Station');
  f.renderer.restoreOrbitAngles(-.82,.62);f.switchView('wide');
  f.actor.lookZ=-1;const actor={...f.actor};
  const run=f.pick('Station');f.slots=[];run();
  assert.match(f.errors.at(-1),/station/i);assert.equal(f.lens.view,'wide');
  f.slots=[{id:'gallery'}];run();assert.deepEqual(f.actor,actor);
  assert.deepEqual(f.renderer.viewAngles().slice(0,5),['director',.25,-.42,.32,'gallery']);
  assert.equal(f.page,null);assert.equal(f.errors.length,1);
});

test('a changed interpolated height curve rejects the view before a partial restore',()=>{
  const f=setup();f.renderer.setCameraHeight(-50);f.lens.setZoom(1.13);
  const height=f.renderer.viewState().cameraHeight;assert.ok(height<0&&height> -50);f.save();
  f.lens.setZoom(1);f.renderer.setCameraHeight(0);f.switchView('first');
  f.pick()();assert.equal(f.lens.view,'first');assert.equal(f.lens.zoom,5);assert.match(f.errors[0],/height/i);
  f.switchView('follow');f.renderer.setCameraHeight(-50);f.pick()();
  assert.equal(f.lens.zoom,1.13);assert.equal(f.renderer.viewState().cameraHeight,height);
});

test('expired controls, interrupted writes and a changed scene preserve prior entries',()=>{
  const f=setup();f.save('First');const prior=[...f.rows];
  const stale=f.pick('First');f.open();f.switchView('wide');stale();assert.equal(f.lens.view,'wide');
  f.command('save')();const old=f.submit;f.open();old();assert.deepEqual([...f.rows],prior);
  f.command('save')();f.field.value='Late';f.state.map.worldLayout.signature='new';f.submit();
  assert.deepEqual([...f.rows],prior);assert.match(f.errors.at(-1),/scene/i);
  f.dropped=true;f.save('Lost');assert.match(f.errors.at(-1),/unconfirmed/i);
  f.dropped=false;f.quota=true;f.save('Full');assert.match(f.errors.at(-1),/full/i);
  assert.deepEqual([...f.rows],prior);f.quota=false;f.submit();assert.equal(f.rows.size,2);
});

test('damaged, changed and removed records cannot mutate camera settings',()=>{
  const f=setup();f.save('First');const [id,raw]=[...f.rows][0];const prefix=id.slice(0,-replayDigest(raw).length);
  const run=f.pick('First');f.rows.set(id,raw+' ');run();assert.match(f.errors.at(-1),/changed/i);
  const mark=JSON.parse(raw);
  for(const invalid of [{...mark,time:Number.MAX_SAFE_INTEGER},{...mark,lens:{...mark.lens,zoom:99}},
    {...mark,basis:'free',lens:{...mark.lens,view:'free'},pose:{x:0,y:0,z:0,pitch:800,yaw:.4}}]){
    const data=JSON.stringify(invalid);f.rows.set(prefix+replayDigest(data),data);
  }
  f.open();assert.equal(f.page.items.length,1);assert.equal(f.rows.size,4);
  f.rows.set(id,raw);f.pick('First');f.command('remove')();f.command('confirm')();
  assert.equal(f.rows.size,3);assert.equal(f.rows.has(id),false);assert.deepEqual(f.writes,[]);
});

test('bookmark visit keeps Remove independent of retained Restore and Remove',()=>{
  const f=setup();
  f.save('Station');f.switchView('wide');
  const restore=f.pick('Station'),remove=f.command('remove');
  const original=[...f.rows],writes=[...f.writes],actor={...f.actor};
  remove();
  const confirmation=f.page;
  restore();remove();
  assert.deepEqual(f.writes,writes);assert.equal(f.lens.view,'wide');
  assert.equal(f.page,confirmation);assert.deepEqual(f.actor,actor);
  assert.deepEqual([...f.rows],original);assert.deepEqual(f.notes,[]);
  f.command('keep')();
  f.command(f.page.items.find(item=>item.id.startsWith('view-')).id)();
  f.command('restore')();
  assert.equal(f.lens.view,'follow');assert.equal(f.page,null);
  assert.deepEqual(f.actor,actor);assert.deepEqual(f.errors,[]);
});

test('bookmark visit ignores a stale Save and directory Back after same-page replacement',()=>{
  const f=setup();f.open();
  const save=f.command('save'),back=f.page.back;
  save();f.field.value='Current';f.submit();
  const replacement=f.page,stored=[...f.rows];
  save();back();
  assert.equal(f.page,replacement);assert.equal(f.field,null);
  assert.deepEqual([...f.rows],stored);
  f.page.back();assert.equal(f.page,null);assert.deepEqual(f.errors,[]);
});

test('bookmark visit binds both name callbacks to the original field',()=>{
  const f=setup();f.open();f.command('save')();
  const cancel=f.page.back,accept=f.submit;
  f.field.value='Discarded';cancel();
  f.command('save')();
  const field=f.field;field.value='New draft';
  cancel();accept();
  assert.equal(f.field,field);assert.equal(f.rows.size,0);
  f.submit();assert.equal(JSON.parse([...f.rows.values()][0]).name,'New draft');
  assert.deepEqual(f.errors,[]);
});

test('bookmark visit retires Keep, Back and Confirm when the confirmation reopens',()=>{
  const f=setup();f.save('First');const id=f.page.items.find(item=>item.id.startsWith('view-')).id;
  f.command(id)();const details=f.page;
  f.command('remove')();
  const keep=f.command('keep'),remove=f.command('confirm'),back=f.page.back;
  keep();f.command(id)();f.command('remove')();
  const active=f.page;
  keep();back();details.back();remove();
  assert.equal(f.page,active);assert.equal(f.rows.size,1);
  f.command('confirm')();
  assert.equal(f.rows.size,0);assert.deepEqual(f.writes,[]);assert.deepEqual(f.errors,[]);
});
