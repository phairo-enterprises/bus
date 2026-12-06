import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {PLATE_HZ} from '../plate/plate-movement.js';
import {BONUS_MAPS} from '../plate/bonus-maps.js';
import {bonusEntrance} from '../plate/bonus-gallery.js';
import {granTurismo} from '../plate/bonus-gran-turismo.js';

function newDriver(){
  const game=createPlateGame(null,{maps:BONUS_MAPS,cameraBasis:()=>({rightX:1024,rightZ:0}),
    onBonusComplete:()=>assert.fail('A licence cannot finish the whole journey')});
  game.start({mode:'play',actorName:'Visitor'});
  assert.equal(game.enterBonusChapter('gran-turismo'),true);
  const {map}=game.getState(),{points,anchor}=map.bonus;
  let ticks=0,length=0;
  function step(x,z){
    const before=game.getState().actor;
    game.setAnalog(x,z);
    game.step();
    ticks++;
    const result=game.getState();
    if(result.bonus)length+=Math.hypot(result.actor.x-before.x,result.actor.y-before.y,result.actor.z-before.z);
    return result;
  }
  function roll(x,z,untilExit=false){
    for(let i=0;i<3500;i++){
      const state=game.getState();
      if(!state.bonus)return;
      const dx=anchor.x+x-state.actor.x,dz=anchor.z+z-state.actor.z,d=Math.hypot(dx,dz);
      if(d<5 && !untilExit)return;
      const effort=Math.min(.95,Math.max(.35,d/72));
      if(d===0)step(0,0);else step(dx/d*effort,dz/d*effort);
    }
    const {actor,bonus}=game.getState();
    assert.fail('Could not reach '+[x,z]+' from '+[actor.x-anchor.x,actor.y-anchor.y,actor.z-anchor.z]+' ('+bonus.notice+')');
  }
  return {game,points,anchor,step,roll,bonus:()=>game.getState().bonus,
    get ticks(){return ticks;},get length(){return length;}};
}

function acquireFork(d){
  assert.deepEqual(d.bonus().marker,d.points.fork);
  d.roll(507,389);
  assert.deepEqual(d.bonus().checkpoint,d.points.fork);
  assert.deepEqual(d.bonus().marker,d.points.blueMouth);
}

function passPhoto(d,line){
  const {points:p}=d;
  if(line==='high'){
    d.roll(523,202);
    assert.deepEqual(d.bonus().marker,p.jackEye);
    d.roll(750,202);
    assert.deepEqual(d.bonus().marker,p.treadEye);
    d.roll(1230,203);
    assert.deepEqual(d.bonus().marker,p.blueMerge);
    assert.equal(Math.round(d.anchor.y-d.game.getState().actor.y),160);
    d.roll(1810,203);
  }else{
    d.roll(523,511);
    assert.deepEqual(d.bonus().marker,p.socketOne);
    d.roll(745,511);
    assert.deepEqual(d.bonus().marker,p.socketTwo);
    d.roll(1120,636);
    assert.deepEqual(d.bonus().marker,p.socketThree);
    d.roll(1510,516);
    assert.deepEqual(d.bonus().marker,p.goldMerge);
    d.roll(1810,516);
  }
  assert.equal(d.bonus().licenceLine,line);
  assert.deepEqual(d.bonus().marker,p.photoEye);
  d.roll(1960,378);
  d.roll(2140,378);
  assert.equal(d.bonus().stage,1);
  assert.deepEqual(d.bonus().marker,p.bumperBend);
}

function roundCar(d){
  const {points:p}=d;
  d.roll(3322,377);
  assert.deepEqual(d.bonus().marker,p.noseEye);
  d.roll(3315,1490);
  assert.deepEqual(d.bonus().checkpoint,p.noseEye);
  assert.deepEqual(d.bonus().marker,p.backBend);
  d.roll(3315,2576);
  assert.deepEqual(d.bonus().marker,p.rearEye);
  d.roll(2240,2575);
  assert.deepEqual(d.bonus().checkpoint,p.rearEye);
  assert.deepEqual(d.bonus().marker,p.brakeEntry);
  d.roll(1890,2571);
  assert.equal(d.bonus().brakeArmed,true);
  assert.deepEqual(d.bonus().marker,p.brakeBox);
}

function stopInBox(d){
  d.roll(1730,2571);
  for(let i=0;i<180 && d.bonus().stage!==2;i++)d.step(0,0);
  assert.equal(d.bonus().stage,2);
  assert.equal(d.bonus().progress,2);
  assert.equal(d.bonus().carry,'licence-stamp');
}

for(const line of ['high','low'])test('actual stick and plate physics complete the '+line+' garage licence',t=>{
  const driver=newDriver();
  acquireFork(driver);
  passPhoto(driver,line);
  const firstBeat=driver.ticks;
  roundCar(driver);
  stopInBox(driver);
  const secondBeat=driver.ticks-firstBeat;
  assert.ok(firstBeat>3*PLATE_HZ);
  assert.ok(secondBeat>3*PLATE_HZ);
  driver.roll(933,2571,true);
  const {actor,mapId}=driver.game.getState();
  assert.equal(mapId,'backup-strats');
  assert.deepEqual([actor.x,actor.y,actor.z],[bonusEntrance.x,bonusEntrance.y,bonusEntrance.z]);
  assert.equal(actor.grounded,true);
  t.diagnostic(line+' line, photo '+(firstBeat/PLATE_HZ).toFixed(2)+' s, brake '+(secondBeat/PLATE_HZ).toFixed(2)+' s, portal '+(driver.ticks/PLATE_HZ).toFixed(2)+' s, '+Math.round(driver.length)+' units rolled');
});

test('missing the fork returns to its plate, then a brake overshoot can be rearmed without repeating the lap',()=>{
  const d=newDriver();
  acquireFork(d);
  let state;
  for(let n=0;n<1200;n++){
    state=d.step(.95,0);
    if(state.bonus.notice.includes('pulled AiAi back'))break;
  }
  assert.match(state.bonus.notice,/pulled AiAi back/);
  assert.deepEqual([state.actor.x,state.actor.y,state.actor.z],Object.values(d.points.fork));
  assert.equal(state.bonus.licenceLine,null);
  assert.equal(state.bonus.progress,0);
  passPhoto(d,'low');
  roundCar(d);
  d.roll(1470,2571);
  assert.equal(d.bonus().stage,1);
  assert.equal(d.bonus().brakeArmed,false);
  assert.match(d.bonus().notice,/Overshot/);
  d.roll(2030,2571);
  assert.equal(d.bonus().brakeArmed,false);
  d.roll(1880,2571);
  assert.equal(d.bonus().brakeArmed,true);
  stopInBox(d);
});

test('a parked car earns nothing, Leave works and a new visit starts at the fork',()=>{
  const d=newDriver();
  d.game.step(PLATE_HZ*6);
  assert.equal(d.bonus().progress,0);
  acquireFork(d);
  assert.equal(d.game.leaveBonus(),true);
  assert.equal(d.game.getState().actor.grounded,true);
  assert.equal(d.game.enterBonusChapter('gran-turismo'),true);
  assert.deepEqual(d.bonus().marker,d.points.fork);
});

test('the giant coupe and wheels match the scale of a 50 mm AiAi',()=>{
  const {space}=BONUS_MAPS.find(map=>map.bonus.chapterId==='gran-turismo');
  const body=space.solids.find(s=>s.role==='coupe');
  const wheels=space.solids.filter(s=>s.role==='road-wheel');
  assert.equal(body.halfWidth*2,2816);
  assert.equal(wheels.length,4);
  for(const wheel of wheels){
    assert.ok(Math.abs(wheel.base-wheel.top-409.6)<.01);
    const forms=[];
    assert.equal(granTurismo.drawSolid(wheel,(...args)=>forms.push(args)),true);
    assert.equal(forms[0][0],'tube');
    assert.ok(forms.some(form=>form[0]==='ball'));
  }
  assert.equal(body.halfWidth*2/32,88);
  assert.equal(space.width-space.minX,3437);
  assert.equal(space.maxZ-space.minZ,2643);
});
