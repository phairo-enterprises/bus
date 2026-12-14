import {startRunner} from './recorded-runner.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {createPlateGame} from '../plate/plate-runtime.js';
import {PLATE_MAPS} from '../plate/plate-maps.js';
import {gravyGlobs} from '../plate/gravy-run.js';
import {addJungleTree} from '../plate/jungle-monkey.js';

const story=PLATE_MAPS.find(map=>map.id==='safeside-jungle');
const race=PLATE_MAPS.find(map=>map.id==='rat-001');
function start(map) {
  const game=createPlateGame(null,{maps:PLATE_MAPS});
  game.start({mode:'play',mapId:map.id});
  return game;
}
function walk(game,direction,reached) {
  game.press(direction);
  for(let i=0;i<600 && !reached(game.getState());i++)game.step();
  game.press(direction,false);
  const state=game.getState();
  assert.ok(reached(state),JSON.stringify([direction,state.mapId,state.actor]));
}

test('both games use one registered jungle, with campaign-specific starts, items and exits',()=>{
  for(const key of ['platforms','slopes','depthCourse'])assert.equal(story[key],race[key]);
  assert.equal(gravyGlobs(story).length,9);
  assert.equal(gravyGlobs(race).length,0);
  assert.equal(story.coins,undefined);
  assert.equal(race.pickup,undefined);
  assert.deepEqual(race.checkpoints.map(p=>p.requiredCoins),[25,50,75]);
  assert.deepEqual(race.checkpoints.map((gate,i)=>race.coins.filter(p=>
    p.x<=gate.x && (i===0 || p.x>race.checkpoints[i-1].x)).reduce((sum,p)=>sum+p.value,0)),[250,350,400]);
  assert.equal(story.next,'doomland');
  assert.equal(race.next,'rat-002');
});

test('the same shelf connects the cliffside to the story clearing in both directions',()=>{
  const game=start(story);
  // Start on the east-bank landing to exercise the junction without skipping its turns.
  game.placeActor({x:1645,y:story.exit[1],z:0},{arrival:true});
  walk(game,'backward',s=>s.actor.z>=89);
  walk(game,'right',s=>s.actor.x>=1887);
  walk(game,'forward',s=>s.actor.z<=1);
  assert.equal(game.getState().actor.grounded,true);
  assert.equal(game.getState().actor.y,race.spawn[1]);
  assert.equal(game.getState().mapId,story.id);
  assert.equal(game.getState().race,null);
  game.enterMap(race.id);
  walk(game,'right',s=>s.actor.x>=1887);
  walk(game,'backward',s=>s.actor.z>=89);
  walk(game,'left',s=>s.actor.x<=1645);
  walk(game,'forward',s=>s.actor.z<=1);
  assert.equal(game.getState().actor.y,story.exit[1]);
  assert.equal(game.getState().actor.grounded,true);
  assert.equal(game.getState().mapId,race.id);
  assert.equal(game.getState().pickup,null);
});

test('the cliffside fork reaches the lower coin shelf and the finish enforces gate order',()=>{
  const game=start(race);
  const low=race.coins.find(p=>p.value===25),startX=race.spawn[0];
  walk(game,'right',s=>s.actor.x>=startX+69);
  walk(game,'forward',s=>s.actor.z<=-86);
  walk(game,'right',s=>s.actor.x>=low.x);
  assert.equal(game.getState().race.coins<25,true);
  walk(game,'backward',s=>s.actor.z>=-6);
  const state=game.getState();
  assert.equal(state.actor.y,low.y);
  assert.ok(state.race.coins>=25);
  game.placeActor({x:race.exit[0],y:race.exit[1],z:0},{arrival:true});
  game.step();
  assert.equal(game.getState().mapId,race.id);
  assert.equal(game.getState().race.gateIndex,0);
  for(const [i,gate] of race.checkpoints.entries()){
    const coins=race.coins.filter(coin=>coin.x<gate.x && (!i || coin.x>race.checkpoints[i-1].x));
    for(const {x,y} of coins){game.placeActor({x,y,z:0},{arrival:true});game.step();}
    game.placeActor({x:gate.x,y:gate.y,z:0},{arrival:true});game.step();
    assert.equal(game.getState().race.gateIndex,i+1);
  }
  assert.equal(game.getState().race.coins,1000);
  game.placeActor({x:race.exit[0],y:race.exit[1],z:0},{arrival:true});game.step();
  assert.equal(game.getState().mapId,race.next);
});

test('ordinary jumps clear all three race gates on the direct coin line',()=>{
  const records=new Map([[race.id,31]]);
  const game=createPlateGame(null,{maps:PLATE_MAPS,raceRecords:records});
  game.start({mode:'play',mapId:race.id});
  assert.equal(game.getState().race.bestTicks,null);
  const landings=race.platforms.filter(([x])=>x>=race.spawn[0]-25).slice(0,10);
  for(const [i,[x,,width]] of landings.slice(0,-1).entries()){
    walk(game,'right',s=>s.actor.x>=x+width-15);
    game.press('jump');game.press('right');game.step();game.press('jump',false);
    const [next,top]=landings[i+1];
    walk(game,'right',s=>s.actor.x>=next+14);
    game.step(150);
    assert.equal(game.getState().actor.y,top);
  }
  walk(game,'right',s=>s.mapId===race.next);
  assert.equal(records.get(race.id),31);
  const current=records.get(race.raceRecordId);
  assert.ok(current>31);
  game.enterMap(race.id);
  assert.equal(game.getState().race.bestTicks,current);
  game.placeActor({...game.getState().actor,x:race.exit[0]});
  assert.equal(game.getState().race.ranked,false);
  assert.equal(game.getState().race.bestTicks,null);
});

test('talk, jump the tree branches, and return to unlock Monkey Ball without clearing a gate',()=>{
  let unlocks=0;
  const game=createPlateGame(null,{maps:PLATE_MAPS,onMonkeyUnlock:()=>unlocks++});
  startRunner(game,race.id);
  walk(game,'right',s=>s.actor.x>=1930);
  walk(game,'forward',s=>s.actor.z<=-58);
  assert.equal(game.interact(),true);
  assert.equal(game.getState().monkey.phase,'climb');
  walk(game,'forward',s=>s.actor.z<=-146);
  const bounce=()=>{game.press('jump');game.step();game.press('jump',false);};
  bounce();game.step(140);
  assert.equal(game.getState().actor.y,414);
  bounce();walk(game,'forward',s=>s.actor.z<=-209);game.step(140);
  if(game.getState().actor.y!==294){
    bounce();walk(game,'forward',s=>s.actor.z<=-245);game.step(140);
    bounce();walk(game,'backward',s=>s.actor.z>=-210);game.step(140);
  }
  assert.equal(game.getState().actor.y,race.jungleTree.crown);
  assert.equal(game.getState().monkey.phase,'return');
  walk(game,'backward',s=>s.actor.z>=-58);game.step(160);
  assert.equal(game.interact(),true);
  assert.equal(unlocks,1);
  assert.equal(game.getState().race.gateIndex,0);
  assert.equal(game.getState().monkey.equipped,false);
  assert.equal(game.interact(),true);
  assert.equal(game.getState().monkey.equipped,true);
  assert.equal(game.getState().race.ranked,false);
  // Approach the trunk under the branches, climb slowly, and release in mid-climb.
  walk(game,'forward',s=>s.actor.z<=-202);game.step(5);
  const baseY=game.getState().actor.y;
  game.press('jump');game.step(40);
  assert.equal(game.getState().actor.y,baseY-20);
  game.press('jump',false);game.press('backward');game.step();
  assert.ok(game.getState().actor.vz>2.75);
  game.press('backward',false);game.step(599);
  assert.equal(game.getState().monkey.boosted,true);
  game.step();
  assert.equal(game.getState().monkey.boosted,false);
});

test('both views draw the trunk at its climb coordinates and only the race draws the monkey',()=>{
  const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
  const draw=map=>{
    const stage=new T.Group(),resources=[];
    addJungleTree(T,stage,value=>{resources.push(value);return value;},map);
    const positions=stage.children.map(mesh=>mesh.position.toArray());
    resources.forEach(value=>value.dispose());
    return positions;
  };
  const shared=draw(story),field=draw(race);
  assert.deepEqual(field.slice(0,shared.length),shared);
  const {x,z,base,crown}=race.jungleTree;
  assert.deepEqual(shared[0],[x,-(base+crown)/2,z]);
  const [mx,my,mz]=race.monkey;
  assert.deepEqual(field[shared.length],[mx,-my+11,mz]);
});
