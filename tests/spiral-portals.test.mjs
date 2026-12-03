import assert from 'node:assert/strict';
import test from 'node:test';
import {DEV_SPIRAL_LEVELS} from '../plate/dev-spiral-path.js';
import {createSpiralPortals,levelPoint,routeFromCode} from '../plate/spiral-portals.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createRaceRecords} from '../plate/race-records.js';
import {BASIS_SCALE} from '../plate/plate-movement.js';

function storage(){
  const values=new Map();
  return {get length(){return values.size;},key:i=>[...values.keys()][i],getItem:k=>values.get(k)??null,
    setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
}
const codeFor=(a,b)=>[a,b].map(p=>[p.level,p.x,p.z].join(',')).join('>');

test('physical Dev Spiral boards use directional records, earned local points and portable links',()=>{
  const memory=storage(),finished=[],portals=createSpiralPortals(memory,createRaceRecords(memory),r=>finished.push(r));
  const game=createPlateGame(null,{spiralPortals:portals,cameraBasis:()=>({rightX:BASIS_SCALE,rightZ:0}),
    requestFrame:()=>0,cancelFrame:()=>{}});
  game.start({mode:'play'});
  const start=levelPoint(1,'start'),finish=levelPoint(1,'finish');
  game.placeActor(start,{arrival:true});game.step();
  assert.equal(portals.visitedCount,1);
  const run=(a,b,dir)=>{
    game.placeActor(a,{arrival:true});portals.arm(routeFromCode(codeFor(a,b)));game.press(dir);
    for(let i=0;i<2400 && portals.active;i++)game.step();
    game.press(dir,false);
    assert.equal(portals.active,null,'walk to finish: '+JSON.stringify(game.getState().actor));
  };
  run(start,finish,'right');run(finish,start,'left');
  assert.equal(finished.length,2);assert.ok(finished[0].newPortal);assert.equal(finished[1].newPortal,false);
  assert.ok(portals.best(codeFor(start,finish))>0);assert.ok(portals.best(codeFor(finish,start))>0);
  const mid={...start,x:Math.round((start.x+finish.x)/2),z:start.z+13,grounded:true};
  const placed=portals.place(mid);
  assert.throws(()=>portals.place(mid),/already placed/);
  const next=levelPoint(2,'finish');run(placed,next,'right');
  assert.equal(portals.codes()[0].code,codeFor(placed,next));
  assert.equal(createSpiralPortals(memory,createRaceRecords(memory)).earnedCount(),1);
  const otherDevice=createSpiralPortals(storage(),createRaceRecords(storage()));
  otherDevice.arm(routeFromCode(codeFor(placed,next)));
  assert.deepEqual(otherDevice.active.from,placed);
  game.placeActor(start,{arrival:true});portals.arm(routeFromCode(codeFor(start,finish)));game.step();
  game.placeActor(finish,{arrival:true});game.step();
  assert.equal(portals.active,null);assert.equal(finished.length,3);
  game.destroy();
});
test('all authored levels have distinct valid endpoints; off-level challenge codes are rejected',()=>{
  for(const {number} of DEV_SPIRAL_LEVELS){
    const route=routeFromCode(codeFor(levelPoint(number,'start'),levelPoint(number,'finish')));
    assert.ok(route,'level '+number);
  }
  assert.equal(routeFromCode('1,99999999,99999999>1,10000,111'),null);
  assert.equal(routeFromCode(codeFor(levelPoint(1,'start'),levelPoint(1,'start'))),null);
});
