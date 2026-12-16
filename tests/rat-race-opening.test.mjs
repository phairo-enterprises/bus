import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {raceSight,raceSilhouette} from '../plate/rat-race-sight.js';
import {avatarRadius} from '../plate/plate-camera.js';
import {createRaceOpening,raceCue,raceView} from '../plate/rat-race-opening.js';
import {BASIS_SCALE,PLATE_HZ as hz} from '../plate/plate-movement.js';
import {createDemoCamera} from '../plate/demo-camera.js';
import {entryDemoSave,demoSave} from '../plate/demo-save.js';

test('the start graphic follows the seat signal and the fixed tick, even after dropped frames',()=>{
  const cue=(phase,phaseTick)=>raceCue({phase,phaseTick});
  assert.equal(cue('lobby',1234),'Speed Lobby');
  for(let n=0;n<hz*3;n++)assert.equal(cue('countdown',n),String(3-Math.floor(n/hz)));
  assert.equal(cue('countdown',3*hz),'1');
  assert.equal(cue('running',0),'GO');
  assert.equal(cue('running',hz*.8-1),'GO');
  assert.equal(cue('running',hz*.8),'');
  assert.equal(cue('finished',1),'Finish');
  assert.equal(cue('unknown',0),'');
});

test('the opening sight and camera point up the same lane and a manual orbit starts at that shot',()=>{
  const p=Object.freeze({id:'7',x:297,y:175,z:-5114,lookX:0,lookZ:-BASIS_SCALE});
  const show=(heading,t,still=false)=>raceView(p,{phase:'countdown',phaseTick:t},heading,still);
  for(const angle of [0,-.52,Math.PI/2,Math.PI,-Math.PI/2]){
    const {actor,demoCamera:cam}=show(angle,148);
    const {eye,target}=cam.shot;
    assert.ok(actor.lookX*(target.x-eye.x)+actor.lookZ*(target.z-eye.z)>0);
    const sight=Math.atan2(actor.lookX,actor.lookZ),azimuth=Math.atan2(target.x-eye.x,target.z-eye.z);
    assert.ok(Math.cos(sight-azimuth)>.999999);
    assert.deepEqual([actor.x,actor.y,actor.z],[p.x,p.y,p.z]);
    assert.equal(p.lookZ,-BASIS_SCALE);
    const lens=createDemoCamera();
    assert.equal(lens.frame(actor,148,cam),cam);
    lens.rotate(2,0);
    const shot=lens.frame(actor,149,cam).shot;
    assert.equal(lens.selection(),'orbit');
    const before=Math.atan2(eye.x-target.x,eye.z-target.z);
    const after=Math.atan2(shot.eye.x-actor.x,shot.eye.z-actor.z);
    assert.ok(Math.cos(before-after)>.999);
  }
  assert.deepEqual(show(0,0,true),show(0,174,true));
});

test('the display uses the original logo, clears on release, and limits overlapping shunt pictures',t=>{
  const old=new Map(['document','MAXLocusText','devicePixelRatio'].map(k=>[k,globalThis[k]]));
  t.after(()=>{for(const [k,v] of old)if(v===undefined)delete globalThis[k];else globalThis[k]=v;});
  const text=[],images=[],dishes=[];
  const logo={complete:true,naturalWidth:1408,naturalHeight:1029,getAttribute:()=>'/plate/plate-logo.png'};
  const g={drawImage(...a){images.push(a);},scale(){},translate(...p){dishes.push(p);},
    fillRect(){},clearRect(){},beginPath(){},lineTo(){},closePath(){},fill(){},save(){},restore(){}};
  const sheet={getContext:()=>g,setAttribute(k,v){this[k]=v;},remove(){this.parentNode=null;}};
  const root={dataset:{},append(c){c.parentNode=root;},querySelector:()=>logo};
  globalThis.document={createElement:()=>sheet};globalThis.devicePixelRatio=2;
  globalThis.MAXLocusText={fill(g,s,x,y){text.push([s,x,y,parseFloat(g.font)/9]);},stroke(){}};
  const {draw,hide}=createRaceOpening(root);
  for(const [width,height] of [[280,480],[390,844],[640,320],[844,390],[1024,768],[2048,1152],[4096,2160]]){
    sheet.clientWidth=width;sheet.clientHeight=height;
    for(const [phase,phaseTick,expected] of [['lobby',20,'Speed Lobby'],['countdown',0,'3'],['countdown',hz,'2'],
        ['countdown',hz*2,'1'],['running',0,'GO'],['running',hz,''],['finished',10,'Finish']]){
      text.length=images.length=0;
      draw({phase,phaseTick});
      assert.equal(root.dataset.raceCue,expected);
      assert.equal(root.dataset.racePhase,phase);
      assert.equal(images.length,phase==='countdown'?1:0);
      if(phase==='countdown'){
        assert.equal(images[0][0],logo);
        assert.deepEqual(text.map(v=>v[0]).slice(0,2),['Rat Race','Level 1']);
      }
      for(const [s,x,y,k] of text){
        assert.ok(x<sheet.width&&x>=0&&y>=0&&y<sheet.height);
        assert.ok(x-(s.length*3-.5)*k>0 && x+(s.length*3-.5)*k<sheet.width+1,s+' fits '+width);
      }
      assert.ok(sheet.width<=2048&&sheet.height<=2048);
    }
  }
  const basis={eye:{x:0,y:0,z:0},right:{x:1,y:0,z:0},forward:{x:0,y:0,z:1},up:{x:0,y:1,z:0},
    projection:{offsetX:0,offsetY:0,x:1,y:1}};
  const hit={age:16,at:{x:0,y:2,z:150},radius:32,hits:[{x:22,y:2,z:165,value:2}]};
  for(const [items,count] of [[[{...hit,hits:[]}],0],[[{...hit,age:hz}],0],
      [[{...hit,at:{x:0,y:2,z:-1}}],0],[[hit,hit,hit],1]]){
    dishes.length=0;
    draw({phase:'running',phaseTick:hz,items},basis,true);
    assert.equal(dishes.length,count);
  }
  // The price follows the active gate, never the wallet or a projected gate behind the lens.
  for(const [gate,z,expect] of [[0,400,'25'],[1,400,'50'],[2,400,'75'],[2,-40,null],[3,400,null]]){
    text.length=0;
    draw({phase:'running',phaseTick:hz,nearGate:{x:0,y:68,z},gate,thresholds:[25,50,75]},basis);
    assert.deepEqual(text.map(x=>x[0]),expect?[expect]:[]);
  }
  hide();assert.equal(sheet.parentNode,null);assert.deepEqual(root.dataset,{});
  assert.doesNotMatch(readFileSync(new URL('../index.html',import.meta.url),'utf8'),/II, captain/);
});

test('the Auto race view inks only the physical silhouette of the transparent shell',()=>{
  const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
  const show={mode:'demo',raceDisplay:{},demoCamera:{shot:{id:'demo/rat-race'}}};
  assert.equal(raceSight(show),true);
  for(const alternate of [{mode:'manual'},{raceDisplay:null},{demoCamera:{}},{demoCamera:{shot:{id:'orbit'}}}]){
    assert.equal(raceSight({...show,...alternate}),false);
  }
  const scene=new T.Scene(),resources=[],update=raceSilhouette(T,scene,o=>{resources.push(o);return o;});
  assert.equal(scene.children.length,1);
  const loop=scene.children[0];
  const center=new T.Vector3(287,-186,-5210),p=new T.Vector3();
  const positions=loop.geometry.getAttribute('position');
  assert.equal(loop.material.depthTest,true);
  assert.equal(loop.material.depthWrite,false);
  for(const offset of [[12,120,-314],[10,-42,113],[0,0,-17],[0,17,0]]){
    const eye=center.clone().add(new T.Vector3(...offset));
    update(eye,center);loop.updateMatrixWorld(true);
    assert.ok(loop.visible);
    for(let i=0;i<positions.count;i++){
      p.fromBufferAttribute(positions,i).applyMatrix4(loop.matrixWorld);
      const radius=p.clone().sub(center),ray=p.clone().sub(eye);
      assert.ok(Math.abs(radius.length()-avatarRadius)<1e-5);
      assert.ok(Math.abs(ray.normalize().dot(radius))<1e-5);
    }
  }
  for(const eye of [center,center.clone().addScalar(1),null]){
    update(eye,center);assert.equal(loop.visible,false);
  }
  assert.equal(resources.length,2);
  for(const r of resources)r.dispose();
});

test('local release upgrades preserve the published Demo slot without admitting an unrelated title',()=>{
  let value;
  const storage={getItem:()=>value,setItem:(k,v)=>{value=v;}};
  const session={traffic:{clock:12},camera:{lens:'auto'},display:{split:false}};
  assert.ok(demoSave('cee3aff156e6',storage).write(session));
  const original=value;
  assert.deepEqual(entryDemoSave('incoming',storage).read(),session);
  assert.equal(value,original);
  assert.ok(demoSave('unrelated',storage).write({...session,race:true}));
  assert.equal(entryDemoSave('incoming',storage).read(),undefined);
});
