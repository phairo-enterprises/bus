import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {acceptsJungleCheckpoint,occupiesStartingBlock} from '../plate/jungle-lineup.js';
import {standingOn} from '../plate/survey-support.js';

test('only verified grids accept older checkpoints and never a later course',()=>{
  const key=n=>'rat-001/super-s9-r'+n+'-1';
  for(const surveyRevision of [8,9,10,11,12]){
    const course={surveyRevision,raceRecordId:key(surveyRevision)};
    for(const n of [6,7,8,9,10,11,12,13]){
      assert.equal(acceptsJungleCheckpoint(course,key(n)),n>=8 && n<=surveyRevision);
    }
    for(const wrong of ['rat-002',key(8)+'0','rat-001/super-s9-r8-2',null]){
      assert.equal(acceptsJungleCheckpoint(course,wrong),false);
    }
  }
  assert.equal(acceptsJungleCheckpoint({surveyRevision:10,raceRecordId:key(11)},key(10)),false);
  assert.equal(acceptsJungleCheckpoint({surveyRevision:13,raceRecordId:key(13)},key(12)),false);
});

function stage(t){
  const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
  t.after(()=>game.destroy());
  const {map}=game.start({mode:'play'});
  return {game,map,seats:map.sharedJungle.lineup.seats};
}

test('all 100 measured positions admit a supported body at the assigned block only',t=>{
  const {map,seats}=stage(t);
  assert.equal(seats.length,100);
  for(const [i,seat] of seats.entries()){
    assert.equal(seat.number,i+1);
    const standing={x:seat.x,y:seat.y,z:seat.z,grounded:true};
    assert.deepEqual(seats.filter(s=>occupiesStartingBlock(map.space,s,standing)).map(s=>s.number),[seat.number]);
    assert.equal(occupiesStartingBlock(map.space,seat,{...standing,grounded:false}),false);
    assert.equal(occupiesStartingBlock(map.space,seat,{...standing,y:standing.y-1/4096}),false);
    assert.equal(occupiesStartingBlock(map.space,{...seat,support:'retired'},standing),false);
  }
});

test('the native foot and the permanent mark differ on a banked starting plank',t=>{
  const {map,seats}=stage(t),seat=seats.at(-1);
  assert.notEqual(seat.y,seat.surface[1]);
  for(const dx of [-21,-19,0,19,21]){
    const x=seat.x+dx,z=seat.z;
    const contact=standingOn(map.space,x,z,seat.support);
    assert.ok(contact);
    assert.equal(occupiesStartingBlock(map.space,seat,{x,y:contact[1],z,grounded:true}),Math.abs(dx)<=19);
  }
});

test('the agreed position at go matters even after leaving and reentering a mark',t=>{
  const {game,map,seats}=stage(t),seat=seats[0];
  assert.ok(game.placeActor(seat,{arrival:true}));
  const admitted=()=>occupiesStartingBlock(map.space,seat,game.getState().actor);
  game.step(3);
  assert.equal(admitted(),true);
  game.press('left');
  for(let i=0;i<180 && admitted();i++)game.step();
  game.press('left',false);
  assert.equal(admitted(),false);
  game.press('right');
  for(let i=0;i<180 && !admitted();i++)game.step();
  game.press('right',false);
  assert.equal(admitted(),true);
});
