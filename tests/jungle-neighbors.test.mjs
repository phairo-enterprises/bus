import {startRace} from './start-race.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {PLATE_MAPS} from '../plate/plate-maps.js';
import {RAT_MAPS} from '../plate/rat-maps.js';
import {PLATE_SCALE as scale,restsOnSurface} from '../plate/plate-movement.js';

// Each row records walking ticks, moving jump ticks including takeoff, then
// released ticks. Recovery legs use R, L, J and - for release.
const tapes=[
  {id:'rat-023',name:'Treetop Galaxy',next:'rat-024',finish:129,
    out:[[193,98,27],[185,100,27],[171,99,27],[176,100,27],[187,98,27],[173,100,27],[169,98,27],[195,93,27]],
    back:[[118,98,27],[189,99,27],[148,98,27],[209,99,27],[174,99,27],[153,99,27],[209,99,27],[198,99,27]],
    align:[["L",39],["-",27],["L",134]],
    recovery:[["R",193],["RJ",1],["R",133,2],["RJ",1],["R",64,"miss"],["R",10],["-",38,11],["J",1],["-",80,3]]},
  {id:'rat-024',name:'Jungle Skyway',next:'rat-025',finish:183,
    out:[[186,99,27],[147,99,27],[217,100,27],[161,100,27],[148,98,27],[219,98,27],[163,98,27],[147,99,27]],
    back:[[52,98,27],[192,99,27],[178,98,27],[184,98,27],[170,100,27],[180,99,27],[182,100,27],[190,98,27]],
    align:[["L",6],["-",27],["L",150]],
    recovery:[["R",191],["RJ",1],["R",64,"miss"],["R",6],["-",38,2],["R",68],["-",30],["J",1],["-",85,10],["L",82],["-",77,2]]},
  {id:'rat-025',name:'Mystic Cave',next:'rat-026',finish:134,
    out:[[182,100,27],[163,98,27],[194,100,27],[118,98,27],[212,99,27],[133,98,27],[202,98,27],[161,100,27]],
    back:[[111,99,27],[144,99,27],[216,98,27],[150,99,27],[180,99,27],[153,99,27],[196,98,27],[167,100,27]],
    align:[["L",36],["-",27],["L",152]],
    recovery:[["R",182],["RJ",1],["R",70,2],["R",142,3],["RJ",1],["R",55,"miss"],["R",13],["-",38,19],["J",1],["-",80,4]]}
];

const keys={R:'right',L:'left',J:'jump'};
const xyz=s=>[s.actor.x,s.actor.y,s.actor.z];
function driver(game,tape,raw){
  const state=()=>game.getState(),start=state(),origin=xyz(start);
  const error=(s,what)=>tape.id+' '+what+' at tick '+s.tick+' on '+s.mapId+' '+JSON.stringify(xyz(s));
  assert.equal(start.mapId,tape.id);assert.equal(start.map.name,tape.name);
  assert.equal(start.map.next,tape.next);assert.equal(start.mode,'play');
  assert.equal(start.movement,'gravy');assert.equal(start.mapTick,0);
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
    for(const [input,n] of tape.align)leg(input,n);
    check(1);assert.deepEqual(xyz(state()),origin);
  }
  function recover(){
    for(const [input,n,mark] of tape.recovery){leg(input,n);if(mark)check(mark);}
  }
  check(1);
  return {outward,returnToStart,recover,finish:()=>leg('R',tape.finish)};
}

for(const tape of tapes)for(const mode of ['finish','return','recover']){
  test(tape.id+' '+tape.name+' · '+mode,t=>{
    const exits=[],game=createPlateGame(null,{maps:PLATE_MAPS,onExit:id=>exits.push(id)});
    t.after(()=>game.destroy());
    startRace(game,tape.id);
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
