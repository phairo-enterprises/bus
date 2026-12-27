import assert from 'node:assert/strict';
import test from 'node:test';
import {EngineLessons} from '../tutorial-catalog.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {PLATE_SCALE} from '../plate/plate-movement.js';
import {createTutorialMap} from '../plate/tutorial-rooms.js';
import {createMovementExperiment} from '../plate/tutorial-movement-model.js';

test('tutorial visits keep the courtyard body, approach and accepted component', t=>{
  const tutorial=createTutorialMap(EngineLessons);
  let body;
  const game=createPlateGame(null,{maps:[tutorial],stepSandbox(_,actor){if(actor)body=actor;}});
  t.after(()=>game.destroy());
  const hub=game.start().map;
  game.step();
  const original=body;
  const pose=({x,y,z})=>({x,y,z});
  const live=()=>pose(game.getState().actor);
  const fixed=()=>({x:original.x/PLATE_SCALE,y:original.y/PLATE_SCALE,z:original.z/PLATE_SCALE});
  const lab=createMovementExperiment(game);
  for(const edit of [false,true,false]){
    const approach=live();
    assert.ok(game.enterMap(tutorial.id));
    assert.deepEqual(fixed(),live());
    assert.notDeepEqual(live(),approach);
    assert.deepEqual(game.parkedCourtyardPose,approach);
    lab.sync();
    assert.deepEqual(lab.state().values,[108,108,108]);
    if(edit){
      lab.propose(118);
      assert.ok(lab.apply());
      assert.deepEqual(lab.state().values,[108,118,118]);
    }
    const accepted=game.getMovementSource();
    assert.ok(game.enterMap(hub.id));
    assert.equal(game.getState().map,hub);
    assert.deepEqual(live(),approach);
    assert.deepEqual(game.getMovementSource(),accepted);
    game.step();
    assert.equal(body,original);
    if(edit)assert.ok(game.setMovement('gravy'));
    assert.equal(game.getMovementSource(),'gravy');
  }
});
