import {startRunner} from './recorded-runner.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {PLATE_MAPS} from '../plate/plate-maps.js';
import {RAT_MAPS} from '../plate/rat-maps.js';
import {PLATE_SCALE as scale,restsOnSurface} from '../plate/plate-movement.js';

// Each row records walking ticks, moving jump ticks including takeoff, then
// released ticks. Recovery legs use R, L, J and - for release.
const tapes=[
  {id:'rat-023',name:'Treetop Galaxy',next:'rat-024',finish:23,
    out:[[13,36,27],[20,40,23],[20,35,28],[20,36,27],[20,40,23],[20,35,28],[20,36,34],[20,40,23]],
    back:[[2,58,18],[1,55,15],[1,54,22],[1,59,17],[1,55,21],[1,54,22],[1,59,17],[1,55,21]],
    recovery:{from:2,legs:[['RJ',1],['R',54],['-',8,'miss'],['R',10,11],['J',1],['-',58,3]]}},
  {id:'rat-024',name:'Jungle Skyway',next:'rat-025',finish:24,
    out:[[14,35,35],[21,34,42],[20,39,24],[20,36,34],[20,34,42],[21,38,25],[21,35,35],[21,34,42]],
    back:[[2,53,10],[1,55,15],[1,58,18],[1,53,24],[2,54,16],[2,57,19],[1,54,9],[1,55,15]],
    recovery:{from:1,legs:[['RJ',1],['R',48],['-',14,'miss'],['-',7,2],['R',8],['J',1],['-',62,10],['L',8],['-',19,2]]}},
  {id:'rat-025',name:'Mystic Cave',next:'rat-026',finish:23,
    out:[[13,32,31],[20,36,40],[20,35,19],[20,32,44],[20,36,27],[20,35,46],[20,32,31],[20,36,40]],
    back:[[1,55,8],[1,51,25],[1,54,0],[1,55,21],[1,51,24],[1,54,27],[1,55,8],[1,51,25]],
    recovery:{from:3,legs:[['RJ',1],['R',49],['-',4,'miss'],['R',13,19],['J',1],['-',58,4]]}}
];

const keys={R:'right',L:'left',J:'jump'};
const xyz=s=>[s.actor.x,s.actor.y,s.actor.z];
function driver(game,tape,raw){
  const state=()=>game.getState(),start=state(),origin=xyz(start);
  const error=(s,what)=>tape.id+' '+what+' at tick '+s.tick+' on '+s.mapId+' '+JSON.stringify(xyz(s));
  assert.equal(start.mapId,tape.id);assert.equal(start.map.name,tape.name);
  assert.equal(start.map.next,tape.next);assert.equal(start.mode,'play');
  assert.equal(start.movement,'runner');assert.equal(start.mapTick,0);
  assert.deepEqual(origin.slice(0,2),start.map.spawn.slice(0,2));
  function leg(input,n){
    if(!n)return;
    const actions=input==='-'?[]:[...input].map(c=>keys[c]);
    const before=state().tick;
    for(const action of actions)game.press(action);
    game.step(n);
    for(const action of actions)game.press(action,false);
    assert.equal(state().tick,before+n,error(state(),'stopped during '+input));
  }
  function check(k){
    const s=state(),msg=error(s,'expected '+k);
    assert.equal(s.mapId,tape.id,msg);assert.equal(s.mapTick,s.tick-start.tick,msg);
    if(k==='miss')assert.equal(s.actor.grounded,false,msg);
    else {
      // Normalize to the source start so translating a blockout preserves the tape.
      const [left,top,width]=raw.platforms[k-1], [x,y,z]=xyz(s);
      const localX=x-origin[0]+raw.spawn[0],localY=y-origin[1]+raw.spawn[1];
      assert.ok(localX>=left&&localX<=left+width&&localY===top&&z===origin[2],msg);
      assert.ok(s.actor.grounded&&restsOnSurface(s.map,{x:x*scale,y:y*scale,z:z*scale}),msg);
    }
  }
  function hop(dir,[walk,flight,rest],target){
    leg(dir,walk);leg(dir+'J',1);leg(dir,flight-1);leg('-',rest);check(target);
  }
  function outward(last=9){for(let k=2;k<=last;k++)hop('R',tape.out[k-2],k);}
  function returnToStart(){
    for(let k=8;k>=1;k--)hop('L',tape.back[8-k],k);
    leg('R',7);check(1);assert.deepEqual(xyz(state()),origin);
  }
  function recover(){
    outward(tape.recovery.from);
    for(const [input,n,mark] of tape.recovery.legs){leg(input,n);if(mark)check(mark);}
  }
  check(1);
  return {outward,returnToStart,recover,finish:()=>leg('R',tape.finish)};
}

for(const tape of tapes)for(const mode of ['finish','return','recover']){
  test(tape.id+' '+tape.name+' · '+mode,t=>{
    const exits=[],game=createPlateGame(null,{maps:PLATE_MAPS,onExit:id=>exits.push(id)});
    t.after(()=>game.destroy());
    startRunner(game,tape.id);
    const drive=driver(game,tape,RAT_MAPS.find(m=>m.id===tape.id));
    if(mode==='recover')drive.recover();
    else {
      drive.outward();
      if(mode==='return')drive.returnToStart();
      else {
        drive.finish();
        const s=game.getState();
        assert.equal(s.mapId,tape.next);
        assert.equal(s.mapTick,0);assert.ok(s.actor.grounded);
        assert.deepEqual(xyz(s).slice(0,2),s.map.spawn.slice(0,2));
      }
    }
    assert.deepEqual(exits,mode==='finish'?[tape.id]:[]);
  });
}
