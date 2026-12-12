import test from 'node:test';
import assert from 'node:assert/strict';
import {courtPlate} from '../plate/arcade-court.js';
import {hollowSoulRooms} from '../plate/hollow-soul-native-geometry.js';
import {hollowSoulSupercuts} from '../plate/hollow-soul-supercuts.js';
import {createWorldLayout,WORLD_PLACES} from '../plate/world-landmarks.js';
import {createCourtyardStream} from '../plate/courtyard-stream.js';
import {plateContains} from '../plate/tectonic-plates.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {BASIS_SCALE} from '../plate/plate-movement.js';

test('both permanent cuts survive world and terrain rebuilds with their native room footprints and markers',()=>{
  const layout=createWorldLayout(WORLD_PLACES);
  const streamed=createCourtyardStream(()=>{}).layout(layout);
  for(const map of [layout,streamed,createWorldLayout(WORLD_PLACES)]){
    const cuts=map.space.plates.filter(p=>p.gameId==='hollow-soul');
    assert.deepEqual(cuts.map(p=>p.id),hollowSoulSupercuts.map(p=>p.id));
    assert.equal(new Set(cuts.map(p=>p.supercutId)).size,2);
    assert.equal(new Set(cuts.map(p=>p.sourceRoom)).size,10);
    for(const p of cuts){
      const source=hollowSoulRooms[p.sourceRoom];
      const dims=[source.bounds.maxX-source.bounds.minX,source.bounds.maxY-source.bounds.minY].map(n=>n*8);
      if(p.supercutId.endsWith('-tinwater'))dims.reverse();
      assert.deepEqual([p.maxX-p.minX,p.maxZ-p.minZ],dims);
      // These selected source meshes are rectangles. Their native perimeter
      // has to agree with both the visible slab and fixed-point collision.
      assert.equal(p.corners.length,4);
      for(const x of [p.minX,p.maxX])for(const z of [p.minZ,p.maxZ])assert(plateContains(p,x,z));
      assert.equal(p.markers.length,source.landmarks.length);
      for(const {point:[x,z]} of p.markers)assert(plateContains(p,x,z));
    }
  }
});

test('walking from the court reaches each source dungeon without a campaign session or a support gap',()=>{
  for(const [dock,strafe,targetX,roomId] of [[144,'left',-112,'starter:A3'],[674,'right',930,'starter:B3']]){
    const game=createPlateGame(null,{cameraBasis:()=>({rightX:BASIS_SCALE,rightZ:0})});
    game.start({mode:'play'});
    assert(game.placeActor({x:dock,y:courtPlate.floor,z:courtPlate.minZ+24},{arrival:true}));
    function walkUntil(arrived){
      for(let tick=0;tick<1000;tick++){
        const {actor,mapId}=game.getState();
        assert.equal(mapId,'backup-strats');
        assert(actor.grounded && actor.y===courtPlate.floor && !actor.inVoid);
        if(arrived(actor))return actor;
        game.step();
      }
      assert.fail('The runner did not reach the next part of the cut.');
    }
    game.press('forward');walkUntil(a=>a.z<=-520);game.press('forward',false);
    // Actively brake at the turn instead of coasting beyond the dock.
    game.press('backward');walkUntil(a=>a.vz===0);game.press('backward',false);
    game.press(strafe);
    const end=walkUntil(a=>strafe==='left'?a.x<=targetX:a.x>=targetX);
    assert(plateContains(hollowSoulSupercuts.find(p=>p.sourceRoom===roomId),end.x,end.z));
    game.destroy();
  }
});
