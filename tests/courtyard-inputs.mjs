import assert from 'node:assert/strict';
import {createCourtyardActivities} from '../plate/courtyard-activities.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {BASIS_SCALE,PLATE_SCALE} from '../plate/plate-movement.js';

// The route component describes stick directions in world axes. The game
// still owns every admission, collision, gear change and movement sample.
export function courtyardInputs(draw){
  const route=createCourtyardActivities(()=>draw);
  const game=createPlateGame(null,{cameraBasis:()=>({rightX:BASIS_SCALE,rightZ:0})});
  let speed=0,admitted=0,requested;
  game.onMovementSample((tick,body,input)=>{
    speed=body.motion?.speed??0;
    if(!requested)return;
    admitted=tick;
    assert.deepEqual(input.stick,requested.stick??null,'stick at tick '+tick);
    for(const action of ['jump','jumpHeld','dash']){
      assert.equal(input[action],Boolean(requested[action]),action+' at tick '+tick);
    }
  });

  function step(count=1){
    for(let i=0;i<count;i++){
      const {actor,map,tick}=game.getState();
      requested=route.input({x:actor.x*PLATE_SCALE,y:actor.y*PLATE_SCALE,z:actor.z*PLATE_SCALE,
        grounded:actor.grounded,motion:{speed}},tick,map);
      const {stick,jump,dash}=requested;
      if(stick){
        // setAnalog quantizes a unit vector itself. Preserve the component's
        // unrounded bearing so its direction is rounded exactly once.
        const target=route.view().target,dx=target.x-actor.x,dz=target.z-actor.z;
        const k=stick.strength/BASIS_SCALE/Math.hypot(dx,dz);
        game.setAnalog(dx*k,dz*k);
      }else game.setAnalog(0,0);
      game.press('jump',Boolean(jump));
      game.press('dash',Boolean(dash));
      game.step();
      assert.equal(admitted,tick+1,'missing courtyard movement sample');
      requested=null;
    }
  }
  return {game,step,view:route.view};
}
