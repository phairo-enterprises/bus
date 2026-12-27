// Observe native tutorial bodies and the live actor separately. No simulated
// reimplementation of input admission, grading, acceleration or gear logic.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createVisit,freeSpawn} from './tutorial-visit.mjs';
import {supportBelow,plateFloorAt} from '../plate/tectonic-plates.js';
import {arcadeColors} from '../plate/arcade-palette.js';
import {EngineLessons} from '../tutorial-catalog.js';
import {pixelPose,applyCameraFraction} from '../plate/plate-camera.js';
import {observedDistance} from '../plate/avatar-vision.js';
import {createPlayTurnClock} from '../plate/play-turn-clock.js';
import {createStrawmanUpdater} from '../plate/strawman-prediction.js';
import {displayPack} from '../plate/online-pack.js';
import {packClaimsContact} from '../plate/pack-contact.js';
import {networkTariff,quoteNetworkCost} from '../plate/network-tariff.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createTutorialMap,tutorialRoomAt,atTutorialExit} from '../plate/tutorial-rooms.js';
import {createMovementExperiment} from '../plate/tutorial-movement-model.js';
import {recordTutorialMacro} from '../plate/tutorial-macro.js';
import {BASIS_SCALE,PLATE_HZ} from '../plate/plate-movement.js';

const map=createTutorialMap(EngineLessons);
function experiment(run,options={},enter=true){
  const game=createPlateGame(null,{maps:[map],cameraBasis:()=>({rightX:BASIS_SCALE,rightZ:0}),...options});
  try{
    game.start({mode:'play'});if(enter)game.enterMap(map.id);
    const lab=createMovementExperiment(game,()=>0);
    return run(game,lab);
  }finally{game.destroy();}
}
const at=(lab,t)=>lab.sample((t+.25)*1000/PLATE_HZ);
const position=({x,y,z})=>[x,y,z];
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function measure(){
  const ids=EngineLessons.lessons.slice(0,91).map(l=>l.id);
  assert.equal(createHash('sha256').update(ids.join('\n')).digest('hex'),
    '405c30604f02478904f7f9055c18dafe85071fb8086a8e55b52b3c16d17f60fc');
  assert.deepEqual(map.tutorial.rooms.slice(0,91).map(r=>r.id),ids);
  assert.deepEqual(EngineLessons.lessons.map(l=>l.number),EngineLessons.lessons.map((_,i)=>String(i+1).padStart(3,'0')));
  const properties=experiment((g,lab)=>lab.state().properties);
  return properties.map(p=>experiment((game,lab)=>{
    const {id,label,min,max,value,description}=p;
    const trial=value<max?value+1:value>min?value-1:value;
    lab.select(id);
    assert.equal(lab.state().selected,id);
    const parked=position(game.getState().actor);
    for(const bad of [min-1,max+1,value+.5])assert.throws(()=>lab.propose(bad),RangeError);
    assert.deepEqual(lab.state().values,[value,value,value]);
    lab.propose(trial);
    const {values,action,identical}=lab.state();
    assert.deepEqual(values,[value,value,trial]);
    assert.equal(game.getMovementSource(),'gravy');
    let first=null,frames=0,changes=0,end=null,apex=[0,0];
    const fields=['x','y','z','gear','retention'];
    for(let t=0;t<5000;t++){
      const [before,now,next]=at(lab,t);
      if(now.tick!==t)break;
      assert.deepEqual(before.raw,now.raw,id);
      const a=now.raw,b=next.raw;
      apex=[Math.min(apex[0],a.y),Math.min(apex[1],b.y)];
      const diff=fields.filter(key=>a[key]!==b[key]);
      if(diff.length&&!first)first={t,changes:diff.map(key=>[key,a[key],b[key]])};
      if(diff.some(k=>k!=='retention'))changes++;
      end=[a,b];frames++;
    }
    assert.ok(frames>1&&frames<5000);assert.equal(identical,changes===0,id);
    lab.replay();
    assert.equal(lab.sample()[0].tick,0);
    assert.equal(lab.apply(),trial!==value,id);
    assert.deepEqual(lab.state().values,[value,trial,trial]);
    const fresh=lab.sample();assert.equal(fresh[2].tick,0);
    assert.deepEqual(fresh[1].raw,fresh[2].raw);
    assert.equal(lab.apply(),false);
    assert.deepEqual(position(game.getState().actor),parked);
    return {id,label,min,max,value,trial,description,action,frames,first,changes,apex,
      last:end.map(pt=>position(pt)),applied:lab.state().values};
  }));
}

export function directions(){
  const tests={};
  const run=(code,setup,options={})=>{
    tests[code]=experiment((g,lab)=>{
      if(['dash','right','dash-right','opening'].includes(code)){
        const {x,y,z}=map.tutorial.rooms.find(r=>r.id==='move-dash');
        g.placeActor({x,y,z:z+(code==='opening'?0:26)},{arrival:true});
      }
      const before=g.getState().actor;
      const pulse=action=>{g.press(action);g.press(action,false);};
      const points=[],sample=label=>{
        const {x,y,z,grounded}=g.getState().actor;
        points.push([label,x-before.x,y-before.y,z-before.z,grounded]);
      };
      setup({g,lab,pulse,sample});
      return points;
    },options);
  };
  run('blocked',({g,pulse,sample})=>{
    g.setLocalStepAdmission(()=>false);pulse('forward');g.step(60);sample('blocked');
    g.setLocalStepAdmission(()=>true);g.step(14);sample('open');g.step(60);sample('release');
  });
  run('cancel',({g,pulse,sample})=>{
    pulse('forward');g.clearInput();g.step(24);sample('clear');
    pulse('forward');g.setPaused(true);g.setPaused(false);g.step(24);sample('pause');
    pulse('forward');g.enterMap('backup-strats');g.enterMap(map.id);g.step(24);sample('return');
  });
  let external=true;
  run('external',({g,pulse,sample})=>{
    pulse('forward');g.step(30);sample('external');external=false;g.step(30);sample('manual');
  },{externalDriver:()=>external});
  run('held',({g,sample})=>{
    g.press('forward');g.step(26);sample('held');g.press('forward',false);g.step(40);sample('released');
    g.step(90);sample('stopped');
  });
  run('repeat',({g,pulse,sample})=>{
    for(let n=0;n<3;n++)pulse('forward');
    g.step(40);sample('triple');
  });
  run('chord',({g,pulse,sample})=>{
    pulse('forward');pulse('backward');pulse('right');g.step(21);sample('diagonal');
  });
  run('jump',({g,pulse,sample})=>{
    pulse('jump');g.step(2);sample('up');g.step(125);sample('landed');
  });
  for(const scenario of ['dash','right','dash-right']){
    run(scenario,({g,pulse,sample})=>{
      if(scenario.includes('right'))g.press('right');if(scenario.includes('dash'))pulse('dash');
      g.step(12);sample('12 ticks');
      g.press('right',false);
    });
    const pt=recordTutorialMacro([{action:scenario,ticks:12}]).frames.at(-1);
    tests[scenario].push(['macro',pt.x,pt.y,pt.z]);
  }
  run('opening',({g,pulse,sample})=>{
    g.press('right');pulse('dash');g.step(12);sample('clear lane');g.press('right',false);
  });
  assert.deepEqual(tests.blocked.map(row=>row[3]),[0,-.25,-.25]);
  for(const code of ['cancel','external'])
    for(const row of tests[code])assert.deepEqual(row.slice(1,4),[0,0,0]);
  assert(tests.held[0][3]<tests.repeat[0][3]&&tests.repeat[0][3]<tests.blocked[1][3]);
  assert.equal(tests.held[1][3],tests.held[2][3]);
  assert(tests.chord[0][1]>0&&tests.chord[0][3]>0);
  assert(tests.jump[0][2]<0&&!tests.jump[0][4]&&tests.jump[1][4]&&tests.jump[1][2]===0);
  for(const [i,j] of [['dash','right'],['right','dash-right']])
    for(const lane of [0,1])assert(tests[i][lane][1]<tests[j][lane][1]);
  assert(tests.dash.every(p=>!p[1]&&!p[3]));
  assert.equal(tests.opening[0][1],tests['dash-right'][1][1]);
  assert(tests['dash-right'][0][1]<tests.opening[0][1]);
  return tests;
}
export function combined(){
  return experiment((g,lab)=>{
    lab.select('retain-ticks');lab.propose(48);
    let first=null;
    for(let t=0;t<110;t++){
      const [,now,next]=at(lab,t);
      if(!equal(position(now.raw),position(next.raw))){
        first={t,x:[now.raw.x,next.raw.x]};break;
      }
    }
    assert(first&&first.x[1]>first.x[0]);
    lab.select('gear-2-at');lab.propose(29);assert(lab.apply());
    lab.select('gear-1-limit');lab.propose(29);assert(lab.apply());
    lab.select('gear-2-at');
    const {values,linkedHistory}=lab.state();
    assert.deepEqual(values,[30,29,29]);assert(linkedHistory);
    lab.select('leap');lab.propose(120);
    assert(g.setMovement('spring'));assert.equal(lab.apply(),false);
    assert.equal(g.getMovementSource(),'spring');
    return {first,linkedHistory,values,staleRejected:true};
  });
}

export function courtyard(){
  const drive=portable=>experiment((g,lab)=>{
    if(portable){lab.select('leap');lab.propose(120);assert(lab.apply());}
    const actor=()=>g.getState().actor;
    const start=actor().x,gears=[];
    g.onMovementSample((t,b)=>{
      const gear=b.motion?.gear??1;
      if(gears.at(-1)?.[1]!==gear)gears.push([t,gear]);
    });
    g.press('right');g.step(160);const x=actor().x;g.press('right',false);g.step(90);
    const stop=actor().x;g.step(20);assert.equal(actor().x,stop);assert(actor().grounded);
    return {gears,held:x-start,coast:stop-x};
  },{},false);
  const world=drive(false),script=drive(true);
  assert.deepEqual(world.gears.map(k=>k[1]),[1,2,3,4,1]);
  assert.equal(world.coast,13.5);
  assert(!script.gears.some(k=>k[1]===4));
  const drift=experiment(g=>{
    const actor=()=>g.getState().actor;
    const pulse=action=>{g.press(action);g.press(action,false);};
    const velocity=({vx,vy,vz})=>[vx,vy,vz];
    const floor=actor().y;
    g.setCourtyardGravity(false);g.press('right');g.step(24);pulse('jump');g.step(5);
    const entry=actor();
    assert(entry.inVoid&&entry.vy<0&&entry.vx>0&&g.getState().canStopDrift);
    g.press('right',false);g.press('backward');g.step(10);
    const turn=actor();assert.deepEqual(velocity(turn),velocity(entry));
    g.press('backward',false);pulse('teleport');g.step();const stop=actor();
    assert.deepEqual(position(stop),position(turn));assert.deepEqual(velocity(stop),[0,0,0]);
    g.step(20);assert.deepEqual(position(actor()),position(stop));
    g.setCourtyardGravity(true);g.step(130);assert.equal(actor().y,floor);
    assert(actor().grounded&&!actor().inVoid);
    return {velocity:velocity(turn),stop:position(stop),floor};
  },{},false);
  return {world,script,drift};
}

export function compareHeading(){
  const run=(rightX,rightZ)=>experiment(g=>{
    const {x,z}=g.getState().actor;
    g.press('forward');g.step(16);g.press('forward',false);
    const actor=g.getState().actor;
    return [actor.x-x,actor.z-z];
  },{cameraBasis:()=>({rightX,rightZ})});
  const forward=run(BASIS_SCALE,0),turned=run(0,BASIS_SCALE);
  assert.equal(forward[0],0);assert(forward[1]<0);assert.equal(turned[1],0);assert.equal(turned[0],-forward[1]);
  return {forward,turned};
}
export function sight(){
  const pose={x:1.25,y:12.5,z:-.25};
  const body=pixelPose(pose),camera={position:{x:0,y:0,z:0}};
  assert.deepEqual(position(body),[1,12,-1]);
  applyCameraFraction(camera,pose,body,'follow');
  assert.deepEqual(position(camera.position),[.25,-.5,.75]);
  assert.deepEqual(position(pose),[1.25,12.5,-.25]);
  const observer={x:0,y:0,z:0,heading:0,range:5},front={x:0,y:3,z:4},rear={...front,z:-4};
  assert.equal(observedDistance(front,observer),5);
  assert.equal(observedDistance(rear,observer),Infinity);
  assert.equal(observedDistance(rear,{...observer,halfAngle:Math.PI}),5);
  assert.equal(observedDistance(rear,{...observer,heading:Math.PI,range:4}),Infinity);
  return {body:position(body),camera:position(camera.position),distance:5,behind:false,panorama:true};
}
export function turnWindow(){
  const link={source:'network',waiting:true,interval:500};
  const clock=createPlayTurnClock(PLATE_HZ);
  clock.advance(0);clock.advance(10,link);clock.configure(1000,false);
  assert.equal(clock.advance(2000,link),0);assert.equal(clock.state.phase,'planning');
  const action={choice:'reverse'};
  assert(clock.submit(action));assert.equal(clock.submit({choice:'stop'}),false);
  assert.equal(clock.advance(2300,link),0);assert.equal(clock.state.phase,'waiting');
  assert.equal(clock.advance(2301),0);let ticks=0;
  for(let i=1;i<=30;i++)ticks+=clock.advance(2301+i*1000/30);
  assert.equal(ticks,PLATE_HZ);assert.equal(clock.state.script,action);
  assert.equal(clock.state.remaining,0);
  return {planned:0,waiting:0,ticks};
}
export function prediction(){
  const owner='observed';
  const stream=createStrawmanUpdater({actor:owner,kind:'pose',horizon:90,rate:10,limit:10000});
  assert.equal(stream.observe(owner,0,{x:3,z:1}),'accepted');
  assert.equal(stream.observe(owner,20,{x:23,z:41}),'accepted');
  const before=stream.at(30);
  assert.deepEqual(before,{x:33,z:61});assert.equal(stream.revision,2);
  assert.equal(stream.observe(owner,10,{x:23}),'accepted');
  const after=stream.at(30);assert.deepEqual(after,{x:23,z:61});assert.equal(stream.revision,3);
  const sample={x:0,y:2,z:0,sampledTick:0,untilTick:12,dx:10,dy:-1,dz:0};
  const poses=[0,4,12,28].map(tick=>displayPack({tick,strawmen:[sample]}).strawmen[0].pose.x);
  assert.deepEqual(poses,[0,10,30,30]);
  const point=(x,y=0)=>({x,y,z:0}),other=point(0);
  const approach=(before,after,y=0)=>packClaimsContact(point(before),point(after,y),other,other);
  const claims=[approach(400,300),approach(400,299),approach(299,299),approach(280,299),approach(400,299,600)];
  assert.deepEqual(claims,[false,true,false,false,false]);
  return {before,after,poses,claims};
}
export function tariff(){
  const row={transport:'http',requestBytes:7};
  const quote=energy=>quoteNetworkCost(row,networkTariff({id:'lesson',unit:'example',decimals:0,
    rates:{http:{fixed:'2',requestBytes:'1',responseBytes:'0',executionUs:'0',energy}}}));
  assert.equal(quote('1'),null);assert.equal(quote('0').subunits,'9');
  return {unknown:quote('1'),zero:quote('0').subunits};
}

export async function walkDecks(){
  const v=createVisit(undefined,{sharedJungleGround:sharedJungleWorld}),{game:g,tap,dialog,commands,f}=v;
  try{
    const admission=await freeSpawn(v),start=position(g.getState().actor);tap('board.apps');
    for(let n=0;n<6&&!f.command('app.engine-tutorial')&&f.command('board.next-page');n++)tap('board.next-page');
    tap('app.engine-tutorial');
    const actor=()=>g.getState().actor;
    let steps=0;
    const tick=n=>{g.step(n);steps+=n;};
    const route=[],reached=[];
    function approach(axis,target){
      const delta=()=>target-actor()[axis];
      for(let pass=0;pass<5&&Math.abs(delta())>6;pass++){
        const dir=Math.sign(delta()),action=axis==='x'?(dir>0?'right':'left'):(dir>0?'backward':'forward');
        const gap=Math.abs(delta()),coast=gap>400?21:gap>125?11:3;
        const control=commands.actions[{forward:'up',backward:'down'}[action]??action];
        control.down('walk');
        let last=actor()[axis];
        for(let i=0;i<3000&&dir*delta()>coast;i++){
          tick(3);
          if(i%35===34){
            assert.notEqual(actor()[axis],last,'Stalled '+action+' '+JSON.stringify(position(actor()))+' target '+target);
            last=actor()[axis];
          }
        }
        control.up('walk');tick(64);
      }
      assert(Math.abs(delta())<12,'Missed '+axis+' '+target+' from '+JSON.stringify(position(actor())));
    }
    function visit(){
      const a=actor();assert(a.grounded);
      if(!g.getState().map.engineTutorial)assert.fail('Left map');
      const target=tutorialRoomAt(map,a);
      assert.ok(target,'Between rooms '+JSON.stringify(position(a)));
      tap('play.use');const d=dialog();
      assert.equal(d?.dataset.room,target.id);
      d.querySelector('.lesson-back').click();assert(!dialog());
      assert.deepEqual(position(actor()),position(a));
      reached.push(target.id);
    }
    const {rooms,rows}=map.tutorial;
    for(const row of rows){
      approach('z',row.z);assert.equal(actor().y,row.y);
      for(const room of rooms.slice(row.start,row.start+row.count)){
        approach('x',room.x);visit();
      }
      route.push([row.id,reached.length,steps]);
      approach('x',row.x);
    }
    for(const row of rows.toReversed().slice(1)){
      approach('z',row.z);assert.equal(actor().y,row.y);
    }
    assert(atTutorialExit(map,actor()));
    assert.deepEqual(reached,rooms.map(r=>r.id));
    const exit=position(actor());tap('play.use');
    assert.equal(g.getState().mapId,'backup-strats');
    assert(v.env.world.playerName);assert.equal(v.f.root.querySelectorAll('.command-board').length,1);
    for(const dt of [0,1,119,480]){
      if(dt)g.step(dt);
      assert(actor().grounded&&!actor().inVoid);assert.deepEqual(position(actor()),start);
    }
    return {steps,route,exit,admission,start,idleTicks:600,rooms:reached.length};
  }finally{v.close();}
}

export function plates(){
  const {x,y,z}=map.tutorial.rooms[0];
  const supports=[-70,0,5].map(delta=>supportBelow(map,{x,y:y+delta,z})?.id??null);
  assert.deepEqual(supports,['tutorial-bench-move-properties-0','tutorial-movement',null]);
  const midpoints=map.space.plates.filter(p=>p.id.startsWith('tutorial-gallery-'))
    .map(p=>plateFloorAt(p,37,(p.minZ+p.maxZ)/2));
  assert.deepEqual(midpoints,[430,406,382,358,334,310]);
  const colors=['cave','neutral','wire'].map(key=>'#'+arcadeColors[key].toString(16));
  assert.deepEqual(colors,['#223366','#555555','#ffffff']);
  return {supports,midpoints,colors};
}

import {createWorldPlay} from '../plate/world-play.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {parseSceneSnapshot} from '../world/scene-snapshots.js';
import {compareNativeVariants} from '../plate/native-movement-trials.js';
import {reactionChoice,turnPlateInput} from '../plate/strawman-turn.js';

// Room 031 distinguishes an observed event from a decision about the next
// input. The historical ability to retroactively execute a rule is separate.
export function landing(){
  const camera=()=>({rightX:BASIS_SCALE,rightZ:0,invertedPitch:false});
  const game=createPlateGame(null,{cameraBasis:camera});
  try{
    game.start({mode:'play'});
    const world=createWorldPlay(game,camera,assert.fail,{setTimeout,clearTimeout});
    game.press('jump');game.step(1);game.press('jump',false);game.step(106);
    const actor=structuredClone(game.getState().actor);
    const save=parseSceneSnapshot(JSON.stringify(world.capture())),snapshot=JSON.stringify(save);
    const lab=createMovementExperiment(game,()=>0);
    lab.select('leap');lab.propose(120);
    const {actions,original,trials}=compareNativeVariants(save,['gravy','spring',lab.proposal()]);
    const landings=[original,...trials].map(row=>{
      const land=row.events.filter(e=>e.kind==='landing');
      assert.equal(land.length,1);return land[0].tick;
    });
    const falling=original.trajectory.find(p=>p[5]>0&&!p.at(-1))[0];
    const hit=landings[0],receipt=original.events.find(e=>e.kind==='landing');
    assert.deepEqual(landings,[71,71,78,79]);assert.equal(falling,37);
    assert.deepEqual(trials[0].trajectory,original.trajectory);
    assert.equal(actions.length,107);
    const script={choice:'continue',reaction:'stop',landing:'reverse',x:1,z:0,pulses:{},held:{}};
    const decision=(contact,grounded)=>{
      const branch=reactionChoice(script.choice,contact,grounded,script);
      const input=turnPlateInput(script,false,branch);
      return [branch,input.left,input.right];
    };
    const reactions=[decision(false,false),decision(false,!!receipt),decision(true,!!receipt)];
    assert.deepEqual(reactions,[['continue',false,true],['reverse',true,false],['stop',false,false]]);
    assert.equal(JSON.stringify(save),snapshot);assert.deepEqual(game.getState().actor,actor);
    assert.equal(game.getMovementSource(),'gravy');
    return {ticks:actions.length,falling,hit,landings,reactions};
  }finally{game.destroy();}
}
