import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {parseSceneSnapshot} from '../world/scene-snapshots.js';
import {createCameraViewState} from '../plate/plate-camera.js';
import {applyGraphicsTier,currentGraphicsTier,saveGpuPreference,gpuPreference} from '../plate/graphics-settings.js';
import {changeRendering,refreshRendering,renderingSaveControls} from '../plate/rendering-preferences.js';
import {RENDERING_KEY,createFieldComparison,readFarResolution,readFieldRadii,reloadCenterRaster,
  reloadWorldRaster,worldRasterMode,centerRasterMode,worldPixelRatio} from '../plate/plate-display.js';
import {RENDERING_PROFILES_KEY,renderingSnapshot,renderingProfiles,saveRenderingProfile,
  retryRenderingProfile,applyRenderingProfile,effectiveRenderingLabel,renderingProfileControls} from '../plate/rendering-profiles.js';

function device(t){
  const stored=new Map(),writes=[];
  let mode='ok';
  const storage={getItem(key){
    if(mode==='unreadable')throw Error('Storage disabled');
    return stored.get(key)??null;
  },setItem(key,value){
    writes.push(key);
    if(mode==='quota')throw Error('Out of space');
    if(mode==='ok')stored.set(key,value);
  }};
  for(const [key,value] of [['localStorage',storage],['devicePixelRatio',2]]){
    const original=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>{if(original)Object.defineProperty(globalThis,key,original);else delete globalThis[key];});
  }
  t.after(()=>{reloadWorldRaster();reloadCenterRaster();});
  function open(webgl=true){
    reloadWorldRaster();reloadCenterRaster();
    const surface={clientWidth:1600,clientHeight:900},limits={maxDisplaySide:1024,maxTextureSize:512};
    let size=readFarResolution(),applications=0;
    const comparison=createFieldComparison({farResolution:()=>size,setFarResolution:n=>{size=n;}},()=>applications++);
    const fields={...comparison.controls,inspect:()=>({configured:{...comparison.configured},outerComparison:comparison.active()})};
    const renderer={fields,frameSource:()=>surface};
    if(webgl){
      // Only exercise the renderer's readback, without instantiating a context.
      const source=readFileSync(new URL('../plate/plate-render.js',import.meta.url),'utf8');
      const body=source.slice(source.indexOf('renderingLimits:'),source.indexOf('graphicsDevice,sphereComparison:'));
      const gl={get drawingBufferWidth(){return limits.width;},get drawingBufferHeight(){return limits.height;}};
      renderer.renderingLimits=()=>runInNewContext('({'+body+'}).renderingLimits()',
        {gl,maxDisplaySide:limits.maxDisplaySide,renderer:{capabilities:limits}});
    }
    function paint(){
      const {clientWidth:w,clientHeight:h}=surface;
      const ratio=worldPixelRatio(w,h,2,webgl?limits.maxDisplaySide:undefined);
      const round=webgl?Math.floor:Math.round;
      limits.width=surface.width=round(w*ratio);limits.height=surface.height=round(h*ratio);
    }
    paint();
    return Object.assign(renderer,{limits,surface,paint,getApplications:()=>applications});
  }
  return {open,stored,writes,storage,set mode(value){mode=value;}};
}

const full={center:8.5,outer:42,centerRaster:'high',worldRaster:'display',resolution:2048};
const low={center:11,outer:18,centerRaster:'blob',worldRaster:'low',resolution:0};
const controls=renderer=>renderingSaveControls(renderer,()=>({}),(_,click)=>({click}));

test('normal field, Center, Donut and outer cap stay separate during comparison and restore on another device',t=>{
  const f=device(t),first=f.open();
  changeRendering(first,full);
  first.fields.setOuterComparison(true);
  first.paint();
  const normal=renderingSnapshot(first);
  assert.deepEqual(normal,{configured:full,effective:{center:8.5,outer:42,worldRaster:{width:1024,height:576},
    centerRaster:{width:512,height:288},resolution:512}});
  assert.deepEqual(saveRenderingProfile(first,'  Studio  '),{saved:true,name:'Studio'});
  changeRendering(first,low);first.paint();
  assert.equal(first.fields.farResolution(),2048);
  assert.equal(first.fields.outerComparison(),true);
  assert.ok(saveRenderingProfile(first,'Pocket').saved);
  assert.equal(renderingSnapshot(first).effective.resolution,256);
  const archive=f.stored.get(RENDERING_PROFILES_KEY);
  const other=f.open();
  Object.assign(other.limits,{maxDisplaySide:4096,maxTextureSize:4096});
  assert.equal(currentGraphicsTier(other.fields),'custom');
  assert.deepEqual(applyRenderingProfile(other,'Studio'),{applied:true,saved:true});
  assert.equal(renderingSnapshot(other),null,'old buffer is still present');
  other.paint();
  assert.deepEqual(renderingSnapshot(other),{configured:full,effective:{center:8.5,outer:42,worldRaster:{width:3200,height:1800},
    centerRaster:{width:768,height:432},resolution:2048}});
  assert.match(effectiveRenderingLabel(other),/3200 × 1800.*2048 px per face/);
  assert.equal(f.stored.get(RENDERING_PROFILES_KEY),archive);
  assert.deepEqual(renderingProfiles(other).profiles[0],{name:'Studio',...normal});
  const reboot=f.open(false);
  assert.deepEqual(renderingSnapshot(reboot).configured,full);
  assert.ok(applyRenderingProfile(reboot,'Pocket').saved);
  reboot.paint();
  assert.equal(renderingSnapshot(reboot).effective.resolution,192);
  assert.deepEqual(renderingSnapshot(reboot).configured,low);
});

test('profile write failure keeps prior bytes across reopen and retries the original snapshot independently',t=>{
  const f=device(t),r=f.open();
  changeRendering(r,full);r.paint();
  assert.ok(saveRenderingProfile(r,'Desk').saved);
  const previous=new Map(f.stored);
  f.mode='quota';
  r.fields.setOuterComparison(true);
  assert.deepEqual(changeRendering(r,low),{applied:true,saved:false});
  r.paint();
  assert.deepEqual(saveRenderingProfile(r,'Desk'),{saved:false,name:'Desk'});
  const before=renderingSnapshot(r);
  assert.deepEqual(f.stored,previous);
  assert.deepEqual(renderingProfiles(f.open()).profiles[0].configured,full);
  // Both operations still own their original values after closing the page.
  assert.deepEqual([...renderingProfiles(r).pending],['Desk']);
  f.mode='ignore';
  assert.equal(retryRenderingProfile(r,'Desk'),false);
  assert.deepEqual(f.stored,previous);
  f.mode='ok';
  assert.ok(changeRendering(r,full).saved);r.paint();
  assert.ok(saveRenderingProfile(r,'Other').saved);
  const calls=r.getApplications(),writes=f.writes.length;
  assert.ok(retryRenderingProfile(r,'Desk'));
  assert.deepEqual(f.writes.slice(writes),[RENDERING_PROFILES_KEY]);
  assert.equal(r.getApplications(),calls);
  assert.equal(renderingProfiles(r).pending.size,0);
  assert.deepEqual(renderingProfiles(r).profiles[0],{name:'Desk',...before});
  assert.equal(renderingProfiles(r).profiles[1].name,'Other');
  assert.deepEqual(renderingSnapshot(r).configured,full);
  assert.ok(r.fields.outerComparison());
});

test('applying a profile retries active preferences only and keeps the normal choice while comparison is visible',t=>{
  const f=device(t),r=f.open();
  changeRendering(r,low);r.paint();
  saveRenderingProfile(r,'Travel');
  changeRendering(r,full);r.paint();
  const previous=new Map(f.stored);
  r.fields.setOuterComparison(true);
  f.mode='ignore';
  const status=controls(r);
  assert.deepEqual(applyRenderingProfile(r,'Travel',status.report),{applied:true,saved:false});
  assert.match(status.status.textContent,/session only/);
  assert.equal(r.fields.farResolution(),2048);
  assert.deepEqual(r.fields.inspect().configured,{center:11,outer:18,resolution:0});
  assert.deepEqual(f.stored,previous);
  refreshRendering(r,{key:null,storageArea:f.storage});
  assert.equal(centerRasterMode(),'blob');assert.equal(worldRasterMode(),'low');
  const count=r.getApplications();
  f.mode='ok';
  const reopened=controls(r);
  reopened.retry.click();
  assert.equal(reopened.retry.hidden,true);
  assert.equal(r.getApplications(),count);
  assert.equal(f.writes.at(-1),RENDERING_KEY);
  assert.equal(f.stored.get(RENDERING_PROFILES_KEY),previous.get(RENDERING_PROFILES_KEY));
  assert.equal(readFarResolution(),0);
  assert.deepEqual(readFieldRadii(),{center:11,outer:18});
  assert.equal(r.fields.farResolution(),2048);
  r.fields.setOuterComparison(false);
  assert.equal(r.fields.farResolution(),0);
});

test('stale and lost buffers cannot claim a save, restored limits and real drawing dimensions override requested pixels',t=>{
  const f=device(t),r=f.open();
  changeRendering(r,low);
  assert.match(saveRenderingProfile(r,'Too early').error,/scene buffer/);
  r.paint();
  r.limits.width=r.limits.height=0;
  assert.match(saveRenderingProfile(r,'Context lost').error,/scene buffer/);
  assert.equal(f.stored.has(RENDERING_PROFILES_KEY),false);
  Object.assign(r.limits,{width:500,height:280,maxTextureSize:128});
  assert.equal(saveRenderingProfile(r,'New limit').saved,true);
  assert.deepEqual(renderingProfiles(r).profiles[0].effective,{center:11,outer:18,resolution:128,
    worldRaster:{width:500,height:280},centerRaster:{width:24,height:13}});
  assert.equal(saveRenderingProfile(r,' ').saved,false);
  assert.equal(f.writes.filter(key=>key===RENDERING_PROFILES_KEY).length,1);
});

test('unreadable or malformed storage never replaces saved profiles or applies partial settings',t=>{
  const f=device(t),r=f.open();
  const initial=renderingSnapshot(r),old={name:'Other',...initial};
  for(const damaged of ['{',JSON.stringify([old,old]),JSON.stringify([{...old,configured:{resolution:0}}]),
    JSON.stringify([{...old,configured:{...initial.configured,view:'first'}}])]){
    f.stored.set(RENDERING_PROFILES_KEY,damaged);
    assert.equal(renderingProfiles(r).unavailable,true);
    assert.equal(applyRenderingProfile(r,'Other').applied,false);
    assert.equal(saveRenderingProfile(r,'Field').saved,false);
    assert.equal(f.stored.get(RENDERING_PROFILES_KEY),damaged);
    assert.deepEqual(renderingSnapshot(r),initial);
  }
  f.mode='unreadable';
  assert.equal(retryRenderingProfile(r,'Field'),false);
  assert.deepEqual(f.writes,[]);
  f.mode='ok';
  f.stored.set(RENDERING_PROFILES_KEY,JSON.stringify([old]));
  assert.equal(retryRenderingProfile(r,'Field'),true);
  assert.ok(saveRenderingProfile(r,'__proto__').saved);
  assert.ok(saveRenderingProfile(r,'夜 🌙').saved);
  assert.deepEqual(renderingProfiles(r).profiles.map(p=>p.name),['Other','Field','__proto__','夜 🌙']);
});

test('profile switching preserves a held movement, release, actor and camera through the next simulation steps',t=>{
  const f=device(t),r=f.open();
  const lens=createCameraViewState('free');
  lens.setZoom(2.25);
  const active=createPlateGame(null),control=createPlateGame(null);
  for(const game of [active,control]){
    game.start({mode:'play'});game.setMovement('spring');
    game.press('left');game.step(5);
  }
  const read=game=>{
    const {actor,tick,revision,movement,mapId}=game.getState();
    return {actor,tick,revision,movement,mapId};
  };
  const start=read(active);
  Object.assign(r,{viewState:()=>({view:lens.view,zoom:lens.zoom}),setView:lens.select,setZoom:lens.setZoom,
    resetView:()=>lens.select('follow'),game:active,releaseInputs:active.clearInput});
  changeRendering(r,low);r.paint();
  saveRenderingProfile(r,'Away');
  applyGraphicsTier('desktop',r.fields);
  assert.ok(applyRenderingProfile(r,'Away').applied);
  assert.deepEqual(read(active),start);
  assert.deepEqual(r.viewState(),{view:'free',zoom:2.25});
  active.step(12);control.step(12);
  assert.notEqual(read(active).actor.x,start.actor.x);
  assert.deepEqual(read(active),read(control));
  for(const game of [active,control]){game.press('left',false);game.step(8);}
  assert.deepEqual(read(active),read(control));
});

test('scene capture excludes device profiles and importing conflicting scene preferences leaves local settings intact',t=>{
  const f=device(t),r=f.open();
  const game=createPlateGame(null);game.start({mode:'play'});
  const world=createWorldPlay(game,()=>null,()=>{});
  changeRendering(r,full);r.paint();
  assert.ok(saveRenderingProfile(r,'Private display').saved);
  const raw=JSON.stringify(world.capture());
  assert.doesNotMatch(raw,/Private display|max\.world\.rendering/);
  const scene=JSON.parse(raw),foreign={renderingProfiles:[{name:'Private display',configured:low}],
    rendering:low,[RENDERING_PROFILES_KEY]:[],[RENDERING_KEY]:low};
  Object.assign(scene,foreign);Object.assign(scene.app,foreign);Object.assign(scene.session,foreign);
  const before=renderingSnapshot(r),saved=[...f.stored];
  assert.ok(world.restore(parseSceneSnapshot(JSON.stringify(scene))));
  assert.deepEqual(renderingSnapshot(r),before);
  for(const [key,value] of saved)assert.equal(f.stored.get(key),value);
  assert.deepEqual(renderingProfiles(r).profiles,[{name:'Private display',...before}]);
});

test('next-load adapter requests report ignored writes without changing the retained choice',t=>{
  const f=device(t);
  assert.ok(saveGpuPreference('default'));
  f.mode='ignore';
  assert.equal(saveGpuPreference('low-power'),false);
  assert.equal(gpuPreference(),'default');
});

test('Graphics reopens on a pending profile, with direct retry and no implicit change to current display settings',t=>{
  const f=device(t),r=f.open();
  const page=()=>{
    let submit;
    const controls=renderingProfileControls(r,{
      tex:(tag,textContent)=>({tag,textContent}),button:(textContent,click)=>({textContent,click}),
      makeSelect:()=>[{},{replaceChildren(...options){this.options=options;}}],
      edit:accept=>{submit=accept;},applied:assert.fail
    });
    const find=label=>controls.find(el=>el.textContent===label);
    return {save(name){find('Save rendering profile').click();submit(name);},
      retry:find('Retry profile save'),text:()=>controls.filter(el=>!el.hidden).map(el=>el.textContent).join(' ')};
  };
  const first=page();
  changeRendering(r,low);r.paint();
  first.save('One');
  changeRendering(r,full);r.paint();
  f.mode='quota';first.save('Second');
  f.mode='ok';changeRendering(r,low);r.paint();
  const reopened=page(),count=r.getApplications();
  assert.match(reopened.text(),/Second · Session only/);
  assert.equal(reopened.retry.hidden,false);
  reopened.retry.click();
  assert.equal(reopened.retry.hidden,true);
  assert.equal(r.getApplications(),count);
  assert.deepEqual(renderingSnapshot(r).configured,low);
  assert.deepEqual(renderingProfiles(f.open()).profiles[1].configured,full);
});
