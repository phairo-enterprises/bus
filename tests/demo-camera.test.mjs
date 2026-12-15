import '../plate/observation-map.js';
import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {PLATE_HZ,PLATE_SCALE as unit} from '../plate/plate-movement.js';
import {cameraStations,createCinematicCamera,cinematicFov} from '../plate/cinematic-camera.js';
import {createCameraAim} from '../plate/camera-aim.js';
import {createDemoCamera,demoLenses,stands} from '../plate/demo-camera.js';
import {createDemoTraffic} from '../plate/demo-traffic.js';
import {createDemoCommands} from '../plate/demo-commands.js';
import {nearestSurface,pickWalk,touchRay} from '../plate/demo-target.js';
import {locateTarget,createTouchDemo} from '../plate/touch-demo.js';
import {openNetwork} from '../plate/demo-vortex.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
game.start({mode:'play'});
const state=game.getState(),map=state.map,graph=openNetwork(map);
after(()=>game.destroy());

function scene(aspect){
  const cinema=createCinematicCamera();
  cinema.mount(map,cameraStations(state));
  const camera=new T.PerspectiveCamera(cinematicFov(aspect),aspect,1,50000),center=new T.Vector3();
  const aim=createCameraAim(T,camera);
  function draw(actor,info,id='auto'){
    const shot=cinema.frame(camera,center,{map,actor,demoCamera:info},id,!!info,aspect);
    aim(center,Math.atan2(camera.position.x-center.x,camera.position.z-center.z),shot.id);
    camera.updateMatrixWorld();
    return shot;
  }
  return {camera,cinema,draw};
}

function clear(eye,actor){
  const at=[actor.x,actor.y-16,actor.z],start=[eye.x,eye.y,eye.z];
  const obstruction=nearestSurface(start,at.map((p,i)=>p-start[i]),1);
  assert.equal(obstruction?.support,undefined,actor.id+' behind '+obstruction?.support);
}
function framed(camera,{x,y,z}){
  const b=new T.Vector3(x,16-y,z).applyMatrix4(camera.matrixWorldInverse);
  for(const [d,k] of [[b.x,0],[b.y,5]]){
    const p=camera.projectionMatrix.elements[k];
    assert.ok(-b.z-Math.abs(d*p)>=16*Math.hypot(1,p),'entire sphere inside the view');
  }
}

test('the real starting T, drop and marked slope favor fixed rear views with two-second minimum dwell',()=>{
  const landscape=scene(1280/720),portrait=scene(390/844),director=createDemoCamera();
  const traffic=createDemoTraffic(map,93);
  const cuts=[];
  let behind=0;
  for(let tick=0;tick<=2840;tick++){
    const a=traffic.status(),actor={...a.pose,id:a.id};
    const info=director.frame(actor,tick),{shot}=info;
    if(cuts.at(-1)?.id!==shot.id)cuts.push({tick,id:shot.id,eye:shot.eye});
    assert.deepEqual(shot.eye,cuts.at(-1).eye);
    const {x,y,z}=shot.eye;
    const dot=(x-actor.x)*actor.lookX+(z-actor.z)*actor.lookZ;
    if(dot<0)behind++;
    else assert.ok(actor.y-y<200 || Math.hypot(x-actor.x,z-actor.z)<240);
    if([304,931,1484,2391].includes(tick)){
      const copy=createDemoCamera();
      copy.restore(structuredClone(director.snapshot()));
      assert.deepEqual(copy.frame(actor,tick),info);
    }
    clear(shot.eye,actor);
    for(const view of [landscape,portrait]){
      assert.equal(view.draw(actor,info),shot);
      framed(view.camera,actor);
    }
    traffic.tick();
  }
  assert.deepEqual(cuts.map(c=>c.id.slice(5)),['tee/0','tee/1','tee/0','rows/0','slope/0','turn/0']);
  assert.ok(behind>2840*.90);
  assert.ok(cuts.every(({tick},i)=>!i||tick-cuts[i-1].tick>=2*PLATE_HZ));
  assert.equal(traffic.metrics().blocked,0);
});

test('the opposite views keep the cast in sight through the reverse lower-row pass',()=>{
  const traffic=createDemoTraffic(map,93),views=new Map(),shots=new Set();
  const view=scene(390/844);
  for(let time=0;time<=2100;time+=12){
    const {actor,peers}=traffic.frame(state);
    for(const a of [actor,...peers]){
      if(!views.has(a.id))views.set(a.id,createDemoCamera());
      const info=views.get(a.id).frame(a,time);
      const shot=view.draw(a,info);
      shots.add(shot.id);
      clear(shot.eye,a);framed(view.camera,a);
    }
    traffic.tick(12);
  }
  assert.equal(views.size,30);
  for(const [id] of stands)for(const end of [0,1])assert.ok(shots.has('demo/'+id+'/'+end),id+' '+end);
});

test('automatic acquisition at every station and directed path has an unobstructed center ray',()=>{
  const view=scene(1);
  let routes=0,steps=0;
  for(const p of graph.values())for(const edge of p.edges){
    const lens=createDemoCamera(),a={x:p.x,y:p.y,z:p.z,id:p.id};
    let tick=0;
    const inspect=()=>{
      const frame=lens.frame(a,tick++),shot=view.draw(a,frame);
      clear(shot.eye,a);framed(view.camera,a);
    };
    inspect();
    for(const [,dx,dy,dz] of edge.steps){
      a.x+=dx/unit;a.y+=dy/unit;a.z+=dz/unit;
      inspect();steps++;
    }
    assert.equal(a.x,graph.get(edge.to).x);
    assert.equal(a.y,graph.get(edge.to).y);
    assert.equal(a.z,graph.get(edge.to).z);
    routes++;
  }
  assert.deepEqual([routes,steps],[123,14265]);
});

test('each fixed stand frames actual unobstructed grid marks and racers in single and split views',()=>{
  const demo=createDemoTraffic(map,93).frame(state);
  for(const aspect of [1120/632,390/844,470/632,390/354]){
    const lens=createDemoCamera(),view=scene(aspect);
    for(const [id,,eye] of stands){
      assert.ok(lens.select(id));
      const info=lens.frame(demo.actor,0);
      assert.equal(info.shot.stand,true);
      assert.equal(view.draw(demo.actor,info),info.shot);
      const visible=point=>{
        const [x,y,z]=point;
        const p=new T.Vector3(x,-y,z).project(view.camera);
        if(p.z>=1 || p.z<0 || Math.abs(p.x)>.94 || Math.abs(p.y)>.84)return false;
        return !nearestSurface(eye,point.map((v,i)=>v-eye[i]),.9998);
      };
      const racers=[demo.actor,...demo.peers].filter(a=>visible([a.x,a.y-16,a.z]));
      const marks=map.sharedJungle.lineup.seats.filter(s=>visible(s.surface));
      assert.ok(racers.length>=2,id+' racers at '+aspect);
      assert.ok(marks.length>=8,id+' numbered marks at '+aspect);
    }
  }
});

test('fixed stands and manual orbit choices survive motion and redraw, without rebinding original stations',()=>{
  const lens=createDemoCamera(),view=scene(16/9);
  const actor=state.actor;
  view.cinema.observe(actor);
  const choices=view.cinema.choices('auto');
  assert.equal(choices.filter(s=>s.frames).length,(state.map.cameras??[]).length);
  for(const choice of choices){
    const shot=view.draw(actor,null,choice.id);
    assert.equal(shot.id,choice.id);
    assert.ok(view.camera.position.toArray().every(Number.isFinite));
  }
  for(const [id,,eye,target] of stands){
    assert.ok(lens.select(id));
    const a=lens.frame(actor,0);
    assert.deepEqual(Object.values(a.shot.eye),eye);
    assert.deepEqual(Object.values(a.shot.target),target);
    assert.deepEqual(lens.frame(graph.get('front'),990),a);
    view.draw(actor,a);
  }
  const original=view.cinema.choices('auto').map(c=>c.id);
  for(const [id,name] of demoLenses){
    assert.equal(lens.select(id),true);
    const shot=lens.frame(actor,0);
    if(id!=='auto')assert.equal(shot.name,name);
    if(id==='shoulder')assert.equal(shot.sightline,'shoulder');
    assert.deepEqual(lens.frame(actor,0),shot);
  }
  lens.select('auto');
  const memo=lens.frame(actor,110);
  lens.rotate(20,2);
  const free=lens.frame(actor,110);
  assert.equal(lens.selection(),'orbit');
  assert.notDeepEqual(memo.shot.eye,free.shot.eye);
  assert.deepEqual(lens.frame(actor,110),free);
  lens.frame(graph.get('front'),2000);
  assert.equal(lens.selection(),'orbit');
  assert.equal(lens.select('bogus'),false);
  view.draw(actor,null,choices[0].id);
  assert.deepEqual(view.cinema.choices('auto').map(c=>c.id),original);
});

test('one touch basis round trips a real marked target through the nested Demo keys, including pause and handback',()=>{
  const traffic=createDemoTraffic(map,20),lens=createDemoCamera(),view=scene(390/844);
  const no=()=>{};
  let exited=false;
  const controller=createDemoCommands(traffic,lens,{change:no,exit:()=>{exited=true;},celebrate:assert.fail});
  const run=id=>{
    const {keys}=controller.face();
    assert.equal(new Set(keys.map(k=>k.code)).size,keys.length);
    const item=keys.find(k=>k.id==='demo.'+id);
    assert.ok(item,id);
    item.run();
  };
  for(let tick=0;tick<960;tick+=4){
    lens.frame(traffic.frame(state).actor,tick);
    traffic.tick(4);
  }
  run('pause');
  const actor=traffic.frame(state).actor;
  view.draw(actor,lens.frame(actor,960));
  const cam=view.camera,els=cam.projectionMatrix.elements;
  const axis=i=>Object.fromEntries(['x','y','z'].map((key,j)=>[key,cam.matrixWorld.elements[4*i+j]*(i===2?-1:1)]));
  const basis={eye:cam.position,right:axis(0),up:axis(1),forward:axis(2),projection:{x:els[0],y:els[5],offsetX:els[8],offsetY:els[9]}};
  const u=.29,v=.52,hit=pickWalk(graph,basis,u,v);
  assert.ok(hit);
  const mark=locateTarget(basis,hit);
  assert.ok(Math.hypot(mark.x-u,mark.y-v)<1e-10);
  assert.equal(pickWalk(graph,basis,NaN,0),null);
  const ray=touchRay(basis,u,v);
  assert.equal(nearestSurface(ray.eye,ray.direction).support,hit.support);
  controller.tap(hit);
  run('watch');
  controller.tap(pickWalk(graph,basis,.71,.52));
  run('then');
  assert.equal(traffic.status().queued.length,1);
  run('bots');run('direct');run('strawman');run('back');
  run('map');run('less');assert.equal(controller.reach,3);
  run('more');run('more');assert.equal(controller.reach,5);
  run('map');run('camera');run('stands');
  assert.deepEqual(controller.face().path,['Demo','Camera','Fixed cameras']);
  controller.face().back();run('lens-sky');
  assert.equal(lens.selection(),'sky');
  traffic.tick(100);
  assert.equal(traffic.clock,960);
  run('pause');traffic.tick(10);
  assert.equal(traffic.status().mode,'strawman');
  assert.equal(traffic.status().control,true);
  run('bots');run('exact');run('direct');run('back');
  traffic.tick();
  assert.equal(traffic.status().mode,'exact');
  assert.equal(traffic.status().control,false);
  assert.equal(traffic.pins().length,2);
  run('exit');assert.equal(exited,true);
});

test('split Demo keeps the same sight mask under the selected camera and keeps the map separate',t=>{
  const previous=new Map(['window','document','devicePixelRatio','ObservationMap','THREE'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  t.after(()=>{for(const [k,original] of previous)if(original)Object.defineProperty(globalThis,k,original);else delete globalThis[k];});
  const node=()=>({style:{},dataset:{},clientWidth:560,clientHeight:404,hidden:false,
    addEventListener(){},append(){},replaceChildren(){},querySelector(){return null;},setAttribute(){},remove(){this.removed=true;},
    getBoundingClientRect(){return {left:0,top:0,width:this.clientWidth,height:this.clientHeight};}});
  const doc={createElement:node,addEventListener(){}},root=node(),canvas=node(),pane=node(),under=[],calls=[];
  pane.parentElement={children:[pane]};
  canvas.ownerDocument=doc;
  canvas.before=layer=>under.push(layer);
  const basis={eye:{x:0,y:0,z:0},right:{x:1,y:0,z:0},up:{x:0,y:1,z:0},forward:{x:0,y:0,z:-1},projection:{x:1,y:1,offsetX:0,offsetY:0}};
  const sight={primary:{x:0,y:15,z:0,yaw:0,pitch:0,roll:0},cameraBasis:basis};
  const mapDraw={...globalThis.ObservationMap,layers:[{normal:1,hologram:.51}],hide(){},cameraFor(){return basis;},
    draw(out,snapshot,o){assert.equal(snapshot,sight);calls.push({out,o});return {drawn:0};}};
  Object.assign(globalThis,{window:{addEventListener(){}},document:doc,ObservationMap:mapDraw,devicePixelRatio:1,THREE:T});
  let opt,borrowed=false,frame=sight;
  const renderer={setCinematic(){},resetView(){},opticalBasis:()=>basis,
    fields:{mapFrame:()=>frame,mapSolids:()=>[]},draw(scene,options){opt=options;options.drawMap();}};
  const demo=createTouchDemo({root,canvas,renderer,local:()=>state,deck:{refresh(){}},leave(){},
    present:(demo,resident)=>borrowed?{...resident,drivingBodies:{camera:'follow'}}:demo,
    canPlay:()=>true,observationMap:pane,paintObservationPanes(){},palette:{},reducedMotion:{matches:true}});
  const use=key=>demo.context().demo.keys.find(k=>k.id==='demo.'+key).run();
  let time=0;
  const paint=()=>{calls.length=0;demo.repaint();demo.draw(time+=12);};
  const live=()=>under.filter(o=>!o.removed);
  demo.start();use('pause');use('map');
  for(const mode of ['tee','follow','first','sky','shoulder','orbit','auto']){
    use('camera');if(mode==='tee')use('stands');use('lens-'+mode);paint();
    assert.equal(opt.projection,true,mode);
    assert.equal(live().length,1,mode);
    assert.equal(calls.length,2);
    const [{out,o},dock]=calls;
    assert.equal(out,live()[0]);assert.equal(o.projection,true);
    assert.deepEqual(o.viewport,{width:560,height:404});
    assert.equal(o.hidePortrait,true);
    assert.equal(o.stand,mode==='tee'||mode==='auto');
    assert.equal(dock.out,pane);assert.equal(dock.o.projection,false);
    assert.equal(out.style.opacity,'0.51');
  }
  assert.equal(under.length,1);
  borrowed=true;paint();assert.equal(live().length,0);assert.equal(opt.projection,false);
  borrowed=false;paint();assert.equal(live().length,1);
  frame=null;paint();assert.equal(live().length,0);frame=sight;
  use('map');paint();assert.equal(live().length,0);
  use('map');paint();assert.equal(live().length,1);
  demo.exit();assert.equal(live().length,0);
});
