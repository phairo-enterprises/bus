import assert from 'node:assert/strict';
import test from 'node:test';
import {BONUS_MAPS} from '../plate/bonus-maps.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {PLATE_HZ} from '../plate/plate-movement.js';
import {quake} from '../plate/bonus-quake.js';

function enter() {
  const game=createPlateGame(null,{maps:BONUS_MAPS,cameraBasis:()=>({rightX:1024,rightZ:0})});
  game.start({mode:'play',actorName:'Visitor'});
  assert.equal(game.enterBonusChapter('quake'),true);
  return game;
}

// Steering uses the same analog seat and 120 Hz simulation as normal play.
// The routes use points on the actual ledges, independently of the marker.
function drive(game,waypoints,done) {
  const {anchor}=game.getState().map.bonus;
  let ticks=0;
  for(const [x,z] of waypoints){
    let reached=false;
    for(let i=0;i<5000;i++){
      const s=game.getState();
      if(done?.(s))return ticks;
      assert.equal(s.mapId,'bonus-quake');
      assert.ok(!s.bonus.notice.includes('pulled AiAi back'),'unexpected fall at '+[x,z]);
      const dx=x+anchor.x-s.actor.x,dz=z+anchor.z-s.actor.z,d=Math.hypot(dx,dz);
      if(d<6){reached=true;break;}
      const effort=Math.min(.87,Math.max(.38,d/85));
      game.setAnalog(dx/d*effort,dz/d*effort);
      game.step(2);
      ticks+=2;
    }
    assert.ok(reached,'could not reach '+[x,z]);
  }
  return ticks;
}

for(const side of ['north','south']){
  test('Quake clears the '+side+' arcade and its upper loop through real movement',t=>{
    const game=enter(),start=game.getState(),p=start.map.bonus.points;
    const z=side==='north'?251:906;
    let ticks=drive(game,[[143,z],[950,z],[1800,z],[1852,582],[2050,582]],
      s=>s.bonus?.quakeLift?.y<p.lift.y);
    const firstRise=game.getState();
    assert.equal(firstRise.bonus.stage,0);
    game.setAnalog(0,0);
    let riseTicks=0;
    while(game.getState().bonus.stage===0 && riseTicks<260){game.step();riseTicks++;}
    const upper=game.getState();
    assert.ok(riseTicks>180,'the cage must travel the shaft');
    assert.equal(upper.bonus.stage,1);
    assert.deepEqual([upper.actor.x,upper.actor.y,upper.actor.z],[p.liftTop.x,p.liftTop.y,p.liftTop.z]);
    ticks+=riseTicks;
    // One seat takes the central span and western return to find the switch.
    // The other reaches the same switch via the east elbow, then doubles back
    // past the wrong face of the operating slipgate before lining up again.
    const toSwitch=side==='north'
      ? [[1644,590],[480,590],[480,164],[1020,164]]
      : [[1650,582],[1650,168],[1020,168]];
    ticks+=drive(game,toSwitch);
    assert.equal(game.getState().bonus.quakeSwitch,true);
    assert.equal(game.getState().bonus.stage,1);
    const toMarkedFace=side==='north'
      ? [[485,164],[485,610],[1034,610]]
      : [[1650,168],[1650,610],[1034,610]];
    ticks+=drive(game,toMarkedFace);
    assert.equal(game.getState().bonus.stage,1);
    ticks+=drive(game,[[1180,610]],s=>s.bonus?.stage===2);
    const stamped=game.getState();
    assert.equal(stamped.bonus.carry,'slipgate-rune');
    assert.ok(Math.abs(stamped.actor.x-p.emerge.x)<2 && Math.abs(stamped.actor.y-p.emerge.y)<2);
    ticks+=drive(game,[[60,583]],s=>s.mapId!=='bonus-quake');
    assert.notEqual(game.mapId,'bonus-quake');
    assert.ok(ticks>3*PLATE_HZ);
    t.diagnostic(ticks+' simulation ticks ('+(ticks/PLATE_HZ).toFixed(2)+' s) including '+riseTicks+' lift ticks');
  });
}

test('Quake ignores lower-level switch contacts, a backwards slipgate and a drive straight at the exit',()=>{
  const map=BONUS_MAPS.find(m=>m.id==='bonus-quake'),p=map.bonus.points,run=quake.createRun(p,map);
  const body=point=>({...point,grounded:true});
  assert.equal(run.advance(0,body(p.lift),body(p.lift)),undefined);
  assert.equal(run.advance(0,body(p.portal),body(p.portal)),undefined);
  const under={...p.switch,y:p.spawn.y,grounded:true};
  assert.equal(run.advance(1,under,under),undefined);
  run.advance(1,body(p.switch),body(p.switch));
  run.advance(1,body(p.gateFace),body(p.gateFace));
  const west=body({...p.slipgate,x:p.slipgate.x-14}),east=body({...p.slipgate,x:p.slipgate.x+14});
  assert.equal(run.advance(1,east,west),undefined);
  assert.deepEqual(run.advance(1,west,east).finish,p.emerge);
});
