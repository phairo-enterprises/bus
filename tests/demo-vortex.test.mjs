import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createDemoTraffic,exactBudget,routines} from '../plate/demo-traffic.js';
import {circuitDraw,compileVortex,openNetwork,watchTicks} from '../plate/demo-vortex.js';
import {findPath,registration} from '../plate/demo-paths.js';
import {createDemoCommands} from '../plate/demo-commands.js';

const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
game.start({mode:'play'});
game.setRatRaceActive(true);
const {map}=game.getState();
after(()=>game.destroy());
const advance=(sim,n)=>{while(n>0){const steps=Math.min(120,n);sim.tick(steps);n-=steps;}};
const live=sim=>JSON.parse(JSON.stringify(sim.status()));
const names=sim=>sim.roster().map(a=>a.name);

test('Cedar steers physically through the lookout while handoffs keep the native heading, registers and checkpoint',()=>{
  const native=createDemoTraffic(map,93),id='demo-cedar';
  let changed=createDemoTraffic(map,93);
  const point=native.graph.get('tipT'),last=native.graph.get('wingT');
  const headings=new Set();
  let sideways=0,turned=false,armed=false,linked=false,prev=native.status().pose;
  native.fidelity('exact');
  changed.fidelity('exact');
  for(let tick=1;tick<=480;tick++){
    native.tick();changed.tick();
    const b=native.status().pose,p=changed.status().pose;
    assert.deepEqual(p,b,'foot and gaze at '+tick);
    const dot=b.lookX*prev.lookX+b.lookZ*prev.lookZ;
    const cross=prev.lookX*b.lookZ-prev.lookZ*b.lookX;
    assert.ok(dot>0 && 5*Math.abs(cross)<dot,'slew at tick '+tick);
    const dx=b.x-prev.x,dz=b.z-prev.z;
    if(dx&&dz){
      headings.add(Math.round(180/Math.PI*Math.atan2(-dx,-dz)));
      if(!armed){changed.fidelity('strawman');armed=true;}
      else if(headings.size===4){
        const snapshot=JSON.parse(JSON.stringify(changed.snapshot()));
        changed=createDemoTraffic(map,93,{checkpoint:snapshot});
      }else if(headings.size>=7&&!linked){changed.fidelity('exact');linked=true;}
    }
    if(!turned)sideways=Math.max(sideways,Math.abs(b.x-point.x));
    if(b.x===point.x&&b.z===point.z&&b.grounded){
      assert.ok(b.lookX<0 && b.lookZ<0,'keep the turn through the stop');
      turned=true;
    }
    if(turned&&b.x===last.x&&b.z===last.z&&b.grounded)break;
    prev=b;
  }
  assert.ok(sideways>1);
  assert.ok(linked&&headings.size>=8);
  assert.ok(turned);
  assert.equal(changed.status().pose.x,last.x);
  assert.equal(changed.status().pose.z,last.z);
  assert.deepEqual(changed.inspect(id).body,native.inspect(id).body);
  assert.equal(changed.metrics().blocked,0);
  assert.ok(changed.metrics().reconstructed>0);
});

test('The synthetic cast shares the registered stage and never takes over the resident',()=>{
  const snapshot=game.getState(),first=structuredClone(snapshot.actor);
  const scene=createDemoTraffic(map,0);
  assert.equal(scene.graph.size,52);
  assert.equal(scene.roster().length,30);
  assert.equal(new Set(names(scene)).size,30);
  assert.equal(scene.follow('stage-runner-2'),false);
  assert.equal(scene.direct('human'),false);
  assert.equal(scene.direct('__proto__'),false);
  assert.equal(scene.fidelity('strawman',true),true);
  scene.tick(30);
  assert.equal(scene.metrics().exact,0);
  assert.equal(scene.metrics().strawman,900);
  const sample=scene.frame(snapshot);
  assert.equal(sample.map,snapshot.map);
  assert.equal(sample.actor.id,'demo-cedar');
  assert.equal(sample.peers.length,29);
  assert.ok([sample.actor,...sample.peers].every(a=>a.synthetic));
  assert.deepEqual(snapshot.actor,first);
  const remote=scene.inspect('demo-mica');
  scene.subscribe('viewer',[remote.plate]);
  assert.equal(scene.fidelity('strawman',true),false);
  scene.tick();
  assert.equal(scene.inspect(remote.id).mode,'exact');
  assert.ok(scene.metrics().exact<=exactBudget);
  scene.subscribe('viewer',[]);
  scene.tick();
  assert.equal(scene.inspect(remote.id).mode,'strawman');
});

test('Seizing a moving bot, changing resolution and pausing cannot spend a tick or change intent',()=>{
  const a=createDemoTraffic(map,813),b=createDemoTraffic(map,813);
  const id=a.status().id;
  a.tick(12);b.tick(12);
  assert.equal(a.direct(id),true);
  const before=live(a);
  assert.equal(before.control,true);
  assert.equal(before.mode,'exact');
  assert.ok(before.cursor>0);
  a.pause(true);
  a.tick(120);a.tick(120);
  assert.deepEqual(live(a),before);
  a.fidelity('strawman');
  a.pause(false);
  a.tick(5);b.tick(5);
  assert.equal(a.status().mode,'strawman');
  assert.equal(a.status().control,true);
  assert.equal(a.status().task,b.status().task);
  assert.deepEqual(a.inspect(id).body,b.inspect(id).body);
  a.fidelity('exact');
  a.tick();b.tick();
  assert.equal(a.status().mode,'exact');
  assert.equal(a.metrics().reconstructed,5);
  a.direct();
  for(let pass=0;pass<12;pass++){
    a.follow(pass%2?'demo-cedar':'demo-lark');
    a.tick(96);b.tick(96);
    assert.deepEqual(a.inspect(id).body,b.inspect(id).body);
    assert.deepEqual(a.inspect(id).checkpoint,b.inspect(id).checkpoint);
    assert.deepEqual(a.inspect(id).path,b.inspect(id).path);
  }
  assert.equal(a.metrics().blocked,0);
  assert.equal(a.status().control,false);
});

test('A supported destination, task, follow-up and group use real registered connections',()=>{
  const a=createDemoTraffic(map,991);
  const hit=a.graph.get('wingT'),to=a.graph.get('railT'),id=a.status().id;
  const old=live(a);
  assert.equal(a.order({...hit,y:hit.y+999},'watch'),false);
  assert.equal(a.order(null,'go'),false);
  assert.deepEqual(live(a),old);
  a.direct();
  const task=a.order(hit,'watch'),next=a.order(to,'then');
  assert.ok(task&&next&&task!==next);
  assert.equal(a.pins().length,2);
  advance(a,243);
  assert.deepEqual(a.status().queued,[to.label]);
  assert.equal(a.status().activity,'Stand watch');
  a.fidelity('strawman');
  a.tick(50);
  a.fidelity('exact');
  a.tick();
  assert.equal(a.inspect(id).parked[0],old.task);
  a.direct();
  advance(a,560);
  assert.deepEqual(a.inspect(id).events.filter(e=>e.type==='arrived').map(e=>e.id),[task,next]);
  assert.equal(a.status().task,old.task);
  assert.equal(a.status().blocked,null);
  assert.equal(findPath(a.graph,'front','stage'),null);
  for(const routine of routines){
    const members=a.run(routine.id);
    assert.equal(members.length,routine.group??1);
    assert.equal(new Set(members).size,members.length);
    advance(a,1250);
    assert.equal(a.metrics().blocked,0);
  }
});

test('local consent follows current plate subscriptions without changing any draw or issuing a prize',()=>{
  const a=createDemoTraffic(map,453),b=createDemoTraffic(map,453);
  const id='demo-mica';
  a.follow(id);
  const contact=a.status().plate;
  a.subscribe('observer-1',[contact],{allowStrawman:true});
  assert.ok(a.fidelity('strawman',true));
  a.tick(12);
  assert.equal(a.metrics().exact,0);
  assert.equal(a.metrics().strawman,12*a.roster().length);
  a.subscribe('observer-2',[contact]);
  assert.equal(a.fidelity('strawman',true),false);
  assert.equal(a.fidelity('strawman'),false);
  a.tick(6);
  assert.equal(a.status().mode,'exact');
  assert.ok(a.metrics().exact>0&&a.metrics().exact<=6*exactBudget);
  a.subscribe('observer-2',[contact],{allowStrawman:true});
  assert.ok(a.fidelity('strawman',true));
  a.tick(12);
  assert.equal(a.status().mode,'strawman');
  a.subscribe('observer-1',[]);
  a.subscribe('observer-2',[]);
  assert.ok(a.fidelity('auto',true));
  advance(a,560);
  advance(b,590);
  assert.deepEqual(a.inspect(id).body,b.inspect(id).body);
  assert.equal(a.inspect(id).visit,b.inspect(id).visit);
  assert.deepEqual(a.inspect(id).checkpoint,b.inspect(id).checkpoint);
  assert.equal(a.metrics().witnessed,0);
});

test('directed off-node movement stops at the requested point and walks back only on handback',()=>{
  const a=createDemoTraffic(map,0),id='demo-cedar';
  const old=a.status().task;
  const source=a.graph.get('stage');
  const hit={...source,z:source.z-22};
  assert.ok(a.direct());
  const order=a.order(hit,'go');
  assert.ok(order);
  const point=a.pin();
  assert.equal(point.z,hit.z);
  a.tick(56);
  const wait=a.status();
  assert.equal(wait.activity,'Ready');
  assert.equal(wait.pose.z,point.z);
  assert.equal(wait.pose.y,point.y);
  assert.equal(wait.pose.x,point.x);
  assert.equal(wait.pose.grounded,true);
  assert.equal(wait.pose.vz,0);
  assert.equal(wait.checkpoint.z,point.z);
  a.fidelity('strawman');
  a.tick(20);
  assert.deepEqual(a.status().pose,wait.pose);
  assert.deepEqual(a.pin(),point);
  assert.deepEqual(a.inspect(id).parked,[old]);
  a.fidelity('exact');
  a.tick(3);
  assert.deepEqual(a.status().pose,wait.pose);
  assert.ok(a.direct());
  a.tick();
  assert.equal(a.status().activity,'Return');
  // Turn around on the spot before retracing the detour.
  a.tick(23);
  assert.equal(a.status().pose.z,point.z);
  assert.ok(a.status().pose.lookZ>0);
  a.tick();
  assert.ok(a.status().pose.z>point.z&&a.status().pose.z<source.z);
  a.tick(50);
  assert.equal(a.status().pose.z,source.z);
  assert.equal(a.status().task,old);
  assert.deepEqual(a.inspect(id).events.filter(e=>e.type==='arrived').map(e=>e.id),[order]);
  assert.equal(a.metrics().blocked,0);
});

test('The large map offers local point radius controls only without an enabled placed pin',()=>{
  const a=createDemoTraffic(map,0);
  let placed=false;
  const commands=createDemoCommands(a,{}, {hasActivePins:()=>placed,change(){}});
  const key=id=>commands.face().keys.find(item=>item.id==='demo.'+id);
  key('map').run();
  assert.equal(commands.reach,4);
  key('more').run();
  assert.equal(commands.reach,5);
  placed=true;
  assert.equal(key('less'),undefined);
  assert.equal(key('more'),undefined);
  assert.match(commands.caption(a.status()),/Placed pins/);
  placed=false;
  key('less').run();
  assert.equal(commands.reach,4);
});

test('The weighted four-leg route occurs near one in a thousand independent starts',()=>{
  const cells=compileVortex(openNetwork(map)),id='demo-mica';
  let hits=0;
  for(let seed=0;seed<262144;seed++)if(circuitDraw(cells,seed,id))hits++;
  assert.ok(hits>190&&hits<330,String(hits));
  assert.equal(watchTicks,60);
});

test('A witnessed mixed circuit needs a requester, all recorded inputs and actual native replay',()=>{
  const estimates=[],a=createDemoTraffic(map,2376,{reviewCost:request=>estimates.push(request)}),id='demo-mica';
  assert.ok(a.follow(id));
  for(let i=0;i<825;i++){
    if([15,128,347].includes(i))a.fidelity('strawman');
    if([49,244,368].includes(i))a.fidelity('exact');
    a.tick();
    if(i<824)assert.equal(a.capture(),undefined);
  }
  const record=a.capture(),mark=a.status().mark;
  assert.equal(mark.proved,false);
  assert.equal(record.legs.length,4);
  assert.deepEqual(record.source,registration(map));
  assert.equal(a.metrics().witnessed,0);
  assert.equal(a.audit('other').ok,false);
  const corruptions=[
    p=>p.legs[0].runs.find(r=>r.steer>0).steer++,
    p=>p.legs.pop(),p=>p.legs[1].runs.splice(1,1),p=>p.legs[1].runs[0].tick++,
    p=>p.legs[0].runs[0].mask^=2,p=>p.legs[2].runs[0].contact=true,
    p=>p.legs[0].runs[0].mode='strawman',p=>p.legs[3].teleport=true,p=>p.legs[1].start++,
    p=>p.source.scene='other',p=>p.source.physics++,p=>p.network='edited',
    p=>p.seed++,p=>p.origin.x++,p=>p.legs[2].state='invented',p=>p.end++,p=>p.visit++
  ];
  for(const mutate of corruptions){
    const copy=structuredClone(record);
    mutate(copy);
    assert.equal(a.audit(mark.witness,copy).ok,false,String(mutate));
    assert.equal(a.metrics().witnessed,0);
  }
  assert.equal(estimates.length,0);
  const proof=a.audit(mark.witness,JSON.parse(JSON.stringify(record)));
  assert.ok(proof.ok,proof.reason);
  assert.equal(proof.name,'Mica');
  assert.equal(proof.native,654);
  assert.equal(proof.recovered,171);
  assert.equal(proof.charged,0);
  assert.equal(proof.official,false);
  assert.equal(a.status().mark.proved,true);
  assert.equal(a.audit(mark.witness).ok,false);
  assert.equal(a.metrics().witnessed,1);
  assert.deepEqual(estimates,[{inputs:825,synthetic:true}]);
  const unobserved=createDemoTraffic(map,2376);
  advance(unobserved,825);
  unobserved.follow(id);
  assert.equal(unobserved.capture(),undefined);
  assert.equal(unobserved.audit(mark.witness,record).ok,false);
  assert.deepEqual(unobserved.inspect(id).body,a.inspect(id).body);
});
