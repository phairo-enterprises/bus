import assert from 'node:assert/strict';
import test from 'node:test';
import {BONUS_MAPS} from '../plate/bonus-maps.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {PLATE_HZ} from '../plate/plate-movement.js';

for(const mistakes of [false,true])test('AiAi works a harbor shift by analog input and Use, '+
  (mistakes?'recovering from a wrong drawer, bad drop, blocked aisle and late punch':'from spawn to portal on the clean route'),t=>{
  const game=createPlateGame(null,{maps:BONUS_MAPS,cameraBasis:()=>({rightX:1024,rightZ:0})});
  game.start({mode:'play'});
  assert.equal(game.enterBonusChapter('shenmue'),true);
  const {anchor,points}=game.getState().map.bonus;
  const startingTick=game.getState().tick;
  let walked=0;
  function state(){return game.getState();}
  function tickToward(x,z){
    const old=state().actor,dx=anchor.x+x-old.x,dz=anchor.z+z-old.z,d=Math.hypot(dx,dz);
    const effort=Math.min(.80,d/50);
    game.setAnalog(d?dx/d*effort:0,d?dz/d*effort:0);
    game.step(2);
    const s=state(),actor=s.actor;
    if(s.mapId==='bonus-shenmue')walked+=Math.hypot(actor.x-old.x,actor.y-old.y,actor.z-old.z);
    return d;
  }
  function until(step,done,label){
    for(let i=0;i<4800;i++){
      if(done())return;
      step();
    }
    const {actor,bonus}=state();
    assert.fail(label+' at '+JSON.stringify({x:actor.x-anchor.x,y:anchor.y-actor.y,z:actor.z-anchor.z,harbor:bonus?.harbor}));
  }
  function walk(x,z){
    until(()=>tickToward(x,z),()=>Math.hypot(state().actor.x-anchor.x-x,state().actor.z-anchor.z-z)<4,'Walk to '+[x,z]);
  }
  function walkTo(key){walk(points[key].x-anchor.x,points[key].z-anchor.z);}
  function useAt(key){walkTo(key);assert.equal(game.interact(),true,'Use '+key);}
  function pedal(key,done){
    const at=points[key];
    until(()=>tickToward(at.x-anchor.x,at.z-anchor.z),()=>done(state().bonus.harbor),'Operate '+key);
    walkTo('console');
  }

  if(mistakes){
    // Cross both drawers on foot. Each requires a deliberate read or selection.
    walk(125,502);walkTo('morning');walkTo('afternoon');
    assert.equal(state().bonus.stage,0);
    assert.equal(game.interact(),true);assert.match(state().bonus.notice,/both entries/);
    useAt('clock');walk(125,500);walk(133,617);
  }
  walk(750,617);useAt('roster');
  assert.equal(anchor.y-state().actor.y,128);
  walk(725,617);walk(129,617);walk(125,505);
  if(mistakes){useAt('morning');assert.match(state().bonus.notice,/shift closed/);}
  else useAt('clock');
  useAt('afternoon');assert.equal(state().bonus.stage,1);
  const readTick=state().tick;
  walk(1055,391);walk(1055,792);walk(843,838);walk(843,966);walk(1456,966);walkTo('console');
  assert.equal(anchor.y-state().actor.y,116);
  if(mistakes){assert.equal(game.interact(),true);assert.match(state().bonus.notice,/Empty forks/);}

  pedal('east',h=>h.x===1360);pedal('north',h=>h.z===240);
  assert.equal(game.interact(),true);assert.equal(state().bonus.harbor.loaded,true,JSON.stringify(state().bonus.harbor));
  assert.equal(state().bonus.stage,1);
  if(mistakes){
    assert.equal(game.interact(),true);assert.match(state().bonus.notice,/refuses this drop/);
    // Keep driving into the cargo stack for half a second. The truck stops.
    const east=points.east,driveEast=()=>tickToward(east.x-anchor.x,east.z-anchor.z);
    until(driveEast,()=>state().bonus.objective.startsWith('Yard obstacle.'),'Contact the stack');
    const stopped=state().bonus.harbor.x;
    for(let i=0;i<30;i++)driveEast();
    assert.equal(state().bonus.harbor.x,stopped);
    walkTo('console');
  }
  pedal('south',h=>h.z===635);pedal('east',h=>h.x===2080);
  assert.equal(game.interact(),true);assert.equal(state().bonus.harbor.delivered,true,JSON.stringify(state().bonus.harbor));
  assert.equal(state().bonus.harbor.loaded,false);assert.equal(state().bonus.stage,1);
  walk(1443,966);walk(846,966);walk(857,792);walkTo('punch');
  function waitBell(open){until(()=>tickToward(1190,790),()=>state().bonus.harbor.bell===open,'Wait for the shift bell');}
  if(mistakes){waitBell(false);assert.equal(game.interact(),true);assert.match(state().bonus.notice,/between chimes/);}
  waitBell(true);assert.equal(game.interact(),true);assert.equal(state().bonus.stage,2);
  const endTick=state().tick;
  const beatDistance=walked;
  game.clearInput();
  const portal=points.portal;
  until(()=>tickToward(portal.x-anchor.x,portal.z-anchor.z),()=>state().mapId==='backup-strats','Roll into return portal');
  assert.match(state().notice,/Shenmue chapter complete/);
  t.diagnostic('Gravy at '+PLATE_HZ+' Hz: '+(readTick-startingTick)+' ticks for investigation, '+
    (endTick-readTick)+' ticks for cargo and punch, '+((endTick-startingTick)/PLATE_HZ).toFixed(1)+
    ' s to both beats and '+Math.round(beatDistance)+' units rolled, '+(state().tick-startingTick)+' ticks / '+
    ((state().tick-startingTick)/PLATE_HZ).toFixed(1)+' s from spawn through portal.');
});
