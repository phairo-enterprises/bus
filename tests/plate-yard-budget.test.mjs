import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {beginPlateBodyBudget,plateBodyTotals} from '../plate/plate-body-budget.js';
import {freshYard,yardPlacements,yardScene} from '../plate/hollow-soul-yard.js';
import {createYardArt} from '../plate/hollow-soul-assets/tinwater-yard.js';

const three=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const plateId='starter:B0';

test('map geometry follows the saved Tinwater rack through attachment, carry and cart fitting',()=>{
  const yard=freshYard();
  const rider={id:'rider',plateId,x:328,y:30};
  const bike={id:'own-bike',component:'ride',plateId};
  const art=createYardArt(three);
  function update(measure=true){
    const placements=yardPlacements(yard);
    beginPlateBodyBudget('yard-save',[rider,bike],placements);
    if(measure){
      const {props}=yardScene(yard,rider);
      art.update(props);
      art.measure(props);
    }
    return plateBodyTotals().find(row=>row.plateId===plateId);
  }
  try{
    const initial=update();
    assert.equal(initial.mapObjects,9);
    assert.equal(initial.avatars,3);
    assert.equal(initial.unmeasuredMapObjects,0);
    assert.ok(initial.mapFaces>0);
    yard.rack={u:0,v:0};
    yard.phase='rack-cart';
    const pending=update(false);
    assert.equal(pending.unmeasuredMapObjects,1);
    assert.ok(pending.mapFaces<initial.mapFaces);
    const carried=update();
    assert.equal(carried.mapFaces,initial.mapFaces);
    yard.rack=null;
    yard.cart={u:1,v:0};
    yard.phase='rough';
    const fitted=update();
    assert.equal(fitted.mapObjects,9);
    assert.ok(fitted.mapFaces>carried.mapFaces);
    rider.plateId='starter:B1';
    const away=update(false);
    assert.equal(away.mapObjects,9);
    assert.equal(away.avatars,2);
    assert.equal(away.mapFaces,fitted.mapFaces);
    const object={id:'script-prop',plateId,kind:'map',x:0,y:0};
    beginPlateBodyBudget('yard-save',[bike],[object]);
    assert.equal(plateBodyTotals()[0].mapObjects,1);
    beginPlateBodyBudget('yard-save',[bike],[{...object,plateId:'starter:B1'}]);
    assert.equal(plateBodyTotals().find(row=>row.plateId===plateId).mapObjects,0);
    beginPlateBodyBudget('yard-save',[bike]);
    assert.equal(plateBodyTotals().length,1);
    assert.equal(plateBodyTotals()[0].mapObjects,0);
  }finally{
    art.dispose();
    beginPlateBodyBudget(null,[]);
  }
});
