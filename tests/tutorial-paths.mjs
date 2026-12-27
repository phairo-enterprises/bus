// Offline inputs only. The menu commands and storage/replay APIs are those of MAX.
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import {createVisit,mountCabinet,freeSpawn} from './tutorial-visit.mjs';
import {library} from '../plate/pass-app-library.js';
import {retainDriveObservations,readDriveObservations} from '../plate/pass-app-observations.js';
import {readPhoneRoute} from '../plate/traversal-catalog.js';
import {PLATE_HZ} from '../plate/plate-movement.js';
import {createPlateGame,PLATE_DEVICES} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createMinimapPins} from '../plate/minimap-pins.js';
import {openMinimapPinControls} from '../plate/minimap-pin-controls.js';
import {createPieceLibrary,createWorkshop} from '../plate/plate-workshop.js';
import {openWorkshopCommands} from '../plate/workshop-commands.js';
import {openRatLens} from '../plate/rat-course/cabinet.js';
import {createScreenFeeds} from '../plate/plate-screen-feeds.js';
import {atAvatarEye} from '../plate/plate-camera.js';
import {installerService,offersInstallers} from '../plate/max-installer-cabinet.js';
function controls(){
  let page;
  const ctx={
    toast:message=>assert.fail(message),
    show(next){const prior=page;page=next;prior?.onClose?.();},
    currentVisit(){const original=page;return ()=>page===original;},
    edit(label,value,submit,back,onClose){ctx.show({label,value,submit,back,onClose});},
    returnTo3D:()=>ctx.show(null)
  };
  const press=id=>{
    const item=page?.items?.find(v=>v.id===id);
    assert.ok(item&&!item.disabled,'Missing '+id+' on '+page?.id+' '+page?.items?.map(q=>q.id));
    return item.run();
  };
  return {ctx,press,getPage:()=>page,get page(){return page;}};
}
export async function traversal(){
  // Two different retained drives. Recording times are source-local, never stitched.
  const trip='f1'.repeat(16);
  const track=[{tMs:500,xMm:0,yMm:0},{tMs:1500,xMm:0,yMm:1000}];
  const drives=[{trip,segment:1,start:0,samples:track},{trip,segment:2,start:0,samples:track.map(p=>({...p,xMm:2000}))}];
  await retainDriveObservations(drives,'test');
  const samples=[{x:0,z:0,t:20,mode:'walk'},{x:1000,z:0,t:1020,mode:'walk'},{x:1500,z:0,t:2020,mode:'vehicle'}];
  const source=JSON.stringify({schema:'wf.phone.traversal.v1',segments:[{samples}]});
  let id,ref;
  const launch=()=>{
    const b=controls();
    const v=createVisit(title=>{assert.equal(title,'Vector Traversal');return b.ctx;},{sharedJungleGround:sharedJungleWorld}),game=v.game;
    const scene=v.commands.traversalScene;
    Object.assign(b.ctx,{game,traversalScene:scene});
    const app={run:()=>v.launch('vector-traversal')};
    return {v,b,scene,app,game};
  };
  const a=launch();
  try{
    const {v,b,app}=a;await freeSpawn(v);
    const make=v.f.doc.createElement;
    let upload;
    v.f.doc.createElement=tag=>{
      const el=make(tag);
      if(tag==='input')el.click=()=>{
        el.files=[new File([source],'Foot.json')];upload=el.onchange();
      };
      return el;
    };
    await app.run();b.press('import-phone');await upload;
    assert.equal(b.page.id,'phone-traversal');
    await b.press('exit');id=b.page.items.find(q=>q.id.startsWith('phone:')).id;
    await b.press('itineraries');b.press('new');await b.page.submit('Round trip');
    async function drive(segment){
      await b.press('drive');
      const row=b.page.items.find(x=>x.label.endsWith('vehicle')&&x.label.includes('segment '+segment+' '));
      assert(row,'Missing drive '+segment);await b.press(row.id);
    }
    await drive(1);await b.press('phone');await b.press(id);await b.press('segment-0');await drive(2);
    const rows=await library('itineraries',null);
    ref=rows.find(r=>r.name==='Round trip').id;
  }finally{a.v.close();}
  const {v,b,app,game,scene}=launch();
  try{
    await freeSpawn(v);await app.run();await b.press('itineraries');await b.press(ref);
    const row=await library('itineraries',ref);
    const modes=row.legs.map(l=>[l.kind,l.segment,l.clock]);
    assert.deepEqual(modes,[['observed',1,'vehicle segment'],['phone',0,'phone segment'],['observed',2,'vehicle segment']]);
    assert.equal(row.legs[1].source,id);assert.equal(row.matches.length,0);
    assert.match(b.page.description,/connecting paths are unknown/);
    assert.deepEqual((await readPhoneRoute(id)).observations[0].samples,samples);
    for(const leg of drives)
      assert.deepEqual((await readDriveObservations(trip,leg.segment,0,2)).map(r=>r.point),leg.samples);
    assert.equal(scene.inspect(),null);
    await app.run();await b.press(id);assert.equal(b.page.id,'phone-traversal');
    b.press('place');const anchor=b.page.value;b.page.submit(anchor);
    const actor=game.getState().actor;
    const sample=()=>scene.sample(game.getState());
    const start=sample();
    assert(start?.ghost);game.step(PLATE_HZ);const end=sample();assert(end?.ghost&&end.x>start.x);
    game.step(PLATE_HZ/2);assert.equal(sample(),null);
    const gap=scene.inspect().status;assert.match(gap,/Gap.*Car/);
    assert.deepEqual(game.getState().actor,actor);
    await app.run();b.press('replay');await b.press('stop');
    assert.equal(scene.inspect(),null);assert.ok(await readPhoneRoute(id));
    await app.run();await b.press(id);b.press('place');b.page.submit(anchor);
    assert.deepEqual(sample(),start);assert.deepEqual(game.getState().actor,actor);
    await app.run();b.press('replay');await b.press('stop');assert.equal(scene.inspect(),null);
    return {modes,matches:row.matches.length,anchor,ghostX:[start.x,end.x],gap,removed:true,placedAgain:true};
  }finally{v.close();}
}

export async function ratRace(){
  const b=controls(),{ctx,press}=b;
  ctx.isPage=id=>b.page?.id===id;
  const v=createVisit(title=>{assert.equal(title,'Rat Race');return ctx;},
    {sharedJungleGround:sharedJungleWorld,onDevice:()=>assert.fail('Unrequested launch')});
  const {game,tap,commands}=v;
  try{
    await freeSpawn(v);const outside=structuredClone(game.getState().actor);
    const cabinet=mountCabinet(v,{PLATE_DEVICES,installerService,offersInstallers,openRatLens,atAvatarEye},ctx);
    const entry='Practice Safe Side Jungle',label='Rat Race map';
    cabinet(entry);
    const lens=game.ratLens;
    assert(lens);assert.equal(lens.id,'drive-rat-race');
    const open=()=>cabinet(label);
    const select=async n=>{
      open();await press('rat-levels');press('rat-levels-'+Math.floor((n-1)/10));press('rat-level-'+n);
      assert.equal(lens.view().selected,n);
    };
    const layers=[];
    function focus(){layers.push(lens.view().layer);tap('play.use');}
    await select(87);focus();focus();lens.refresh(100);
    const walker=lens.walker;
    assert.ok(walker);assert(lens.drivesMain);
    const xyz=()=>{const {x,y,z}=lens.walker.body;return [x,y,z];};
    focus();layers.push(lens.view().layer);
    assert.deepEqual(layers,['glass','solid','avatar','inside']);
    const start=xyz();
    commands.actions.up.down('board');game.step(16);commands.actions.up.up('board');game.step(36);
    const moved=xyz();
    assert.notDeepEqual(moved,start);
    const eye=lens.display(lens.exterior(game.getState())).demoCamera.view;
    assert.equal(eye,'first');
    const origin=lens.view(),destination=origin.target;
    await select(1);const turn=lens.view();
    assert.equal(turn.level,origin.level);assert.equal(turn.physical,origin.physical);
    assert.notDeepEqual(turn.plan,origin.plan);assert.equal(turn.plan.at(-1).id,'rat-001/finish-line');
    assert.deepEqual(turn.target,destination);
    assert.equal(lens.walker.body,walker.body);
    assert.deepEqual(xyz(),moved);
    open();press('rat-end');press('rat-stop');
    assert.deepEqual(game.getState().actor,outside);
    open();press('rat-back');
    assert.ok(lens.closed);assert.equal(game.ratLens,null);
    const resumed=game.getState().tick;game.step(5);assert.equal(game.getState().tick,resumed+5);
    assert.deepEqual(game.getState().actor,outside);
    return {entry,label,layers,start,moved,eye,reselected:1,returned:true,target:turn.target.id,plans:[origin.plan,turn.plan].map(p=>({steps:p.length,first:p[0]?.id??p[0],last:p.at(-1)?.id??p.at(-1)})),level:turn.level,physical:turn.physical};
  }finally{game.ratLens?.close();v.close();}
}

export function minimap(){
  const entries=new Map();
  const storage={get length(){return entries.size;},key:i=>[...entries.keys()][i],
    getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,v),removeItem:k=>entries.delete(k)};
  const store=createMinimapPins({storage,makeId:()=>'tutorial-practice'});
  const game=createPlateGame(null),b=controls();
  try{
    const {map,mapId,actor}=game.start({mode:'play'}),v=[];
    const pose=()=>({mapId,map,position:{x:actor.x,y:actor.y,z:actor.z},yaw:0,pitch:0,roll:0});
    openMinimapPinControls({store,pose,show:b.ctx.show,onError:assert.fail});
    for(const id of ['place-directional','toggle','toggle','type','delete']){
      const label=b.page.items.find(i=>i.id===id)?.label;
      b.press(id);
      const p=store.forMap(mapId)[0];
      v.push([label,p?.type??null,p?.enabled??null]);
      if(p)assert.deepEqual(p.position,pose().position);
    }
    assert.deepEqual(v,[['Place directional pin','directional',true],['Disable pin','directional',false],
      ['Enable pin','directional',true],['Use 360° view','point',true],['Delete pin',null,null]]);
    assert.equal(store.forMap(mapId).length,0);
    return v;
  }finally{game.destroy();}
}

export function history(){
  const library=createPieceLibrary([],null);
  let raw=null,id=0,changes=0;
  const storage={getItem:()=>raw,setItem:(key,value)=>{raw=value;}};
  const open=()=>createWorkshop({library,storage,makeId:s=>s+'-'+(++id)});
  const workshop=open(),before=workshop.document;
  const {ctx,press,getPage}=controls();
  openWorkshopCommands(ctx,{workshop,browser:{document:{createElement:()=>({})}},changed:()=>changes++,actor:()=>({x:0,y:0,z:0,turn:0})});
  const trial='Practice plate';
  const titles=[before.name];
  press('rename');getPage().submit(trial);titles.push(workshop.document.name);
  for(const key of ['undo','redo','undo']){press(key);titles.push(workshop.document.name);}
  assert.deepEqual(titles,[before.name,trial,before.name,trial,before.name]);assert.equal(changes,4);
  assert.deepEqual(open().document,before);assert.equal(workshop.undoDepth,0);
  assert.equal(workshop.redoDepth,1);
  return {titles,changes,restored:true,redo:1};
}

// Real cabinet routing, with inert input tracks and no camera, video or observer.
export async function feeds(){
  const tracks=[];
  function input(){
    const track=new EventTarget();
    track.readyState='live';
    track.stop=()=>{assert.equal(track.readyState,'live');track.readyState='ended';};
    tracks.push(track);
    return {getTracks:()=>[track],getVideoTracks:()=>[track]};
  }
  const media={createElement(kind){
    assert.equal(kind,'video');
    return {videoWidth:1280,videoHeight:720,play:async()=>{},pause(){},removeAttribute(){},load(){}};
  }};
  const ended=[],f=createScreenFeeds(media,id=>ended.push(id));
  const a='subgame-2',b='drive-rat-race';
  const read=()=>[a,b].map(id=>{
    const {active,mode,outputHeight,inherited}=f.info(id);
    return [mode,active?outputHeight:0,inherited];
  });
  try{
    assert(await f.attach('',input()));
    const shared=read();
    assert.deepEqual(shared,[['shared',720,true],['shared',720,true]]);
    const original=f.liveCapture(a);assert(original);assert.equal(f.liveCapture(b),original);
    f.changeResolution(b,-1);
    assert(await f.attach(a,input()));
    const override=read();
    assert.deepEqual(override,[['local',720,true],['shared',480,false]]);
    assert.notEqual(f.liveCapture(a),original);assert.equal(f.liveCapture(b),original);
    f.setRoute(a,'game');const game=read();
    assert.deepEqual(game,[['game',0,true],['shared',480,false]]);
    assert.equal(tracks[1].readyState,'ended');assert.equal(f.liveCapture(b),original);
    f.setRoute(a,'shared');f.resetResolution(b);
    assert.deepEqual(read(),shared);assert.equal(f.liveCapture(a),original);
    tracks[0].dispatchEvent(new Event('ended'));
    assert.deepEqual(ended,['']);assert(!f.hasSources());
    assert(tracks.every(t=>t.readyState==='ended'));
    return {shared,override,game,restored:true,ended:ended.length};
  }finally{f.clear();}
}
