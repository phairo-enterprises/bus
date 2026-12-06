import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {BONUS_MAPS} from '../plate/bonus-maps.js';
import {bonusRoute} from '../plate/bonus-route.js';
import {bonusEntrance} from '../plate/bonus-gallery.js';
import {battlezone} from '../plate/bonus-battlezone.js';
import {ZERO_MAPS} from '../plate/zero-maps.js';
import {PLATE_HZ} from '../plate/plate-movement.js';

const routes=[
  [[409,58],[403,100],[403,318],[73,318],[74,527],[270,531],[325,531]],
  [[132,62],[210,106],[463,106],[533,106],[575,65]],
  [[130,404],[130,102],[604,102],[1160,102],[1160,394],[1160,821],[1020,821],[1190,821],[1300,821],[1460,821]]
];

function gameAtStart(options={}) {
  const game=createPlateGame(null,{maps:BONUS_MAPS,cameraBasis:()=>({rightX:1024,rightZ:0}),...options});
  game.start({mode:'play',actorName:'Local visitor'});
  return game;
}

function assertBoardReturn(game) {
  const {actor,mapId}=game.getState();
  assert.equal(mapId,'backup-strats');
  assert.deepEqual([actor.x,actor.y,actor.z],[bonusEntrance.x,bonusEntrance.y,bonusEntrance.z]);
  assert.equal(actor.grounded,true);
  assert.deepEqual([actor.vx,actor.vy,actor.vz],[0,0,0]);
}

test('holding forward for three seconds cannot clear the garage, harbor or undercroft',()=>{
  const game=gameAtStart();
  for(const id of ['gran-turismo','shenmue','quake']){
    game.enterBonusChapter(id);
    game.setAnalog(1,0);
    game.step(3*PLATE_HZ);
    const {bonus,mapId}=game.getState();
    assert.equal(mapId,'bonus-'+id);
    assert.equal(bonus.stage,0);
    assert.equal(bonus.progress,0);
    game.leaveBonus();
  }
});

test('the chapter selector opens mounted stops independently with their incoming story prop',async()=>{
  const selections=['painting','dragon','battlezone','quake','gran-turismo','shenmue'];
  assert.deepEqual(BONUS_MAPS.map(map=>map.bonus.chapterId),selections);
  const game=gameAtStart({maps:BONUS_MAPS.map(map=>({id:map.id,campaign:map.campaign,chunk:0})),
    loadMap:async meta=>BONUS_MAPS.find(map=>map.id===meta.id),onBonusComplete:()=>assert.fail('Standalone completion')});
  assert.equal(game.enterBonusChapter('star-wars'),false);
  for(const id of selections){
    assert.equal(game.enterBonusChapter(id),true);
    await new Promise(resolve=>setImmediate(resolve));
    const {mapId,bonus,actor}=game.getState();
    assert.equal(mapId,'bonus-'+id);
    assert.equal(bonus.progress,0);
    assert.equal(actor.name,'AiAi');
    assert.equal(bonus.carry,bonusRoute.chapters[bonus.chapter-1]?.carryOut??null);
    assert.equal(game.enterBonusChapter('painting'),false);
    if(id==='dragon'){
      for(const [i,[x,z]] of routes[1].entries())rollTo(game,x,z,i===routes[1].length-1);
      assert.match(game.getState().notice,/chapter complete/);
    }else game.leaveBonus();
    assertBoardReturn(game);
  }
});

// Use normal stick input through the actual plate movement and collision
// solver. These turns follow the landings independently of the target marker.
function rollTo(game,x,z,portal=false) {
  let state=game.getState();
  const {mapId}=state, {anchor}=state.map.bonus;
  for(let i=0;i<5500;i++){
    if(state.mapId!==mapId)return;
    const dx=anchor.x+x-state.actor.x,dz=anchor.z+z-state.actor.z,distance=Math.hypot(dx,dz);
    if(!portal && distance<4)return;
    const effort=Math.min(0.65,Math.max(0.35,distance/82));
    game.setAnalog(dx/distance*effort,dz/distance*effort);
    game.step(2);
    state=game.getState();
  }
  assert.fail('Could not roll to '+[x,z]+' in '+mapId+' during '+state.bonus?.objective);
}

test('six playable beats carry AiAi from Mario through Spyro and Battlezone and back to the spiral',()=>{
  const unexpected=()=>assert.fail('Bonus journey wrote to a campaign or currency callback');
  const game=gameAtStart({onAbility:unexpected,onStoryCast:unexpected,onGlobBegin:unexpected,onExit:unexpected,
    onBonusComplete(){assert.fail('The frontier cannot complete the entire itinerary');}});
  game.setMovement('runner');
  game.enterMap(BONUS_MAPS[0].id);
  const completed=new Set();
  for(const [chapter,turns] of routes.entries()){
    assert.equal(game.getState().bonus.progress,chapter*2);
    assert.equal(game.getState().bonus.carry,bonusRoute.chapters[chapter-1]?.carryOut??null);
    assert.equal(game.getState().actor.name,'AiAi');
    assert.equal(game.getState().movement,'gravy');
    assert.equal(game.getState().canWarp,false);
    assert.equal(game.setMovement('runner'),false);
    for(const [index,[x,z]] of turns.entries()){
      rollTo(game,x,z,index===turns.length-1);
      // A blank receipt sends the visitor back across the line. Change the
      // departure phase after each miss while keeping normal movement input.
      if(chapter===2 && x===1300){
        for(let attempt=0;attempt<10 && game.getState().bonus.stage===1;attempt++){
          rollTo(game,1190,z);
          game.setAnalog(0,0);
          game.step(29*attempt+1);
          rollTo(game,1300,z);
        }
        assert.equal(game.getState().bonus.stage,2,'the timing gate issues a dated receipt');
      }
      const bonus=game.getState().bonus;
      if(bonus){
        completed.add(bonus.progress);
        if(bonus.stage===2)assert.equal(bonus.carry,bonusRoute.chapters[bonus.chapter].carryOut);
        if(bonus.chapter===1 && bonus.stage===1)assert.equal(bonus.carry,null);
      }
    }
    assert.equal(game.mapId,BONUS_MAPS[chapter].next??'backup-strats');
  }
  assert.deepEqual([...completed].sort(),[1,2,3,4,5,6]);
  const restored=game.getState();
  assertBoardReturn(game);
  assert.equal(restored.movement,'runner');
  assert.equal(restored.actor.name,'Local visitor');
  assert.equal(restored.bonus,null);
  assert.match(restored.notice,/Star Wars is the next planned stop/);
});

test('Battlezone timestamps only an eastbound crossing beside the active sweep',()=>{
  const p=BONUS_MAPS.find(map=>map.bonus.chapterId==='battlezone').bonus.points;
  const course=battlezone.createRun(p);
  const at=point=>({...point,grounded:true});
  assert.equal(course.advance(0,at(p.scope),at(p.scope)),undefined);
  for(const echo of [p.westEcho,p.northEcho])course.advance(0,at(echo),at(echo));
  assert.deepEqual(course.advance(0,at(p.scope),at(p.scope)).finish,p.scope);
  course.advance(1,at(p.approach),at(p.approach));
  const west=at({...p.gate,x:p.gate.x-3}),east=at({...p.gate,x:p.gate.x+3});
  assert.equal(course.advance(1,east,west),undefined);
  while(course.view().battlezoneSweep<100)course.advance(1,west,west);
  assert.match(course.advance(1,west,east).notice,/Blank tape/);
  while(Math.abs(course.view().battlezoneSweep)>10)course.advance(1,west,west);
  assert.deepEqual(course.advance(1,west,east).finish,p.cleared);
});

test('an actual fall returns to the earned checkpoint, and Leave works mid-chapter',()=>{
  const game=gameAtStart();
  assert.equal(game.enterMap(BONUS_MAPS[1].id),false);
  game.enterMap(BONUS_MAPS[0].id);
  rollTo(game,409,58);
  rollTo(game,317,55);
  game.setAnalog(0,0.65);
  let state;
  for(let i=0;i<2500;i++){
    game.step();
    state=game.getState();
    if(state.bonus.notice.includes('pulled AiAi back'))break;
  }
  assert.match(state.bonus.notice,/pulled AiAi back/);
  assert.equal(state.bonus.progress,1);
  assert.deepEqual([state.actor.x,state.actor.y,state.actor.z],Object.values(state.map.bonus.points.mark));
  assert.deepEqual([state.actor.vx,state.actor.vy,state.actor.vz],[0,0,0]);
  assert.equal(state.actor.grounded,true);
  assert.equal(game.leaveBonus(),true);
  assertBoardReturn(game);
  assert.equal(game.leaveBonus(),false);
});

test('portal and objective contacts respect story order and all three axes',()=>{
  const game=gameAtStart();
  game.enterMap(BONUS_MAPS[0].id);
  let {points}=game.getState().map.bonus;
  game.placeActor(points.portal,{arrival:true});
  assert.equal(game.interact(),false);
  game.step();
  assert.equal(game.mapId,BONUS_MAPS[0].id);
  game.placeActor({...points.frame,x:points.frame.x+6},{arrival:true});
  game.press('right');game.step(16);game.clearInput();
  assert.deepEqual(game.getState().bonus.frame,points.frame);
  assert.equal(game.enterMap(BONUS_MAPS[1].id),false);
  const wrongHeight={...points.frame,x:points.frame.x-15,y:points.frame.y-60};
  game.placeActor(wrongHeight,{arrival:true});game.step();
  assert.equal(game.getState().bonus.stage,0);
});

test('the hinge needs a high-side approach and an eastward crossing',()=>{
  const game=gameAtStart();
  game.enterMap(BONUS_MAPS[0].id);
  const {points}=game.getState().map.bonus;
  rollTo(game,409,58);
  game.placeActor(points.high,{arrival:true});game.step();
  game.placeActor({...points.portal,x:points.hinge.x+42},{arrival:true});
  rollTo(game,200,531);
  assert.equal(game.getState().bonus.stage,1);
  rollTo(game,275,531);
  assert.equal(game.getState().bonus.stage,2);
});

test('an absent successor leaves an unlocked return portal at the end of the mounted stop',()=>{
  const source=BONUS_MAPS[0];
  // A stale ordinal and a planned successor must never select another physical script.
  const painting={...source,next:'bonus-planned',bonus:{...source.bonus,chapter:2}};
  const planned={...source,id:'bonus-planned',bonus:{...source.bonus,chapterId:'planned'}};
  const game=gameAtStart({maps:[painting,planned],onBonusComplete:()=>assert.fail('A missing chapter cannot complete the whole story')});
  assert.equal(game.enterMap(planned.id),false);
  game.enterMap(BONUS_MAPS[0].id);
  assert.equal(game.getState().bonus.chapterId,'painting');
  const route=routes[0];
  for(const [x,z] of route.slice(0,-1))rollTo(game,x,z);
  assert.match(game.getState().bonus.objective,/return portal to the Dev Spiral/);
  rollTo(game,...route.at(-1),true);
  assertBoardReturn(game);
  assert.match(game.getState().notice,/Returned to the Dev Spiral/);
});

test('generic Back returns safely during a fall and the original Zero file reopens with its unlocks',()=>{
  const saved={map:'safeside-jungle',abilities:{groundJump:true,groundDash:true,airJump:true,airDash:false},
    cast:{active:'tangy',members:{gravy:{groundJump:true},tangy:{groundJump:true,airDash:true}},pads:{'safeside-jungle':1}}};
  const bytes=JSON.stringify(saved);
  const game=gameAtStart({maps:[...BONUS_MAPS,...ZERO_MAPS],onAbility:()=>assert.fail(),onStoryCast:()=>assert.fail()});
  game.enterMap(saved.map,saved);
  const original=game.getState(),cast=game.storyCast();
  assert.equal(original.castMember,'tangy');
  game.enterMap('backup-strats');
  game.enterMap(BONUS_MAPS[0].id);
  game.placeActor({...game.getState().map.bonus.points.spawn,y:game.getState().map.bonus.fallY+3});
  assert.ok(game.enterMap('backup-strats'));
  assertBoardReturn(game);
  game.step(4);
  assertBoardReturn(game);
  assert.equal(JSON.stringify(saved),bytes);
  game.enterMap(saved.map,JSON.parse(bytes));
  const reopened=game.getState();
  assert.equal(reopened.mapId,original.mapId);
  assert.deepEqual(reopened.abilities,original.abilities);
  assert.deepEqual(game.storyCast(),cast);
});
