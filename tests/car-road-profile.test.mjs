import test from 'node:test';
import assert from 'node:assert/strict';
import {estimateCarRoadProfile} from '../plate/car-road-profile.js';

// Closed-form elevations are generated separately from the fitter and tick.
const sample=(s,g,c)=>({xMm:s*1000,yMm:0,zMm:Math.round(g*s+c*s*s/200),yawMrad:0});

test('two global road constants recover a curved road through forward and reverse travel',()=>{
  const points=[0,10,20,40,20,0,-10].map(s=>sample(s,-20,40));
  assert.deepEqual(estimateCarRoadProfile(points),{gradePermille:-20,gradeChangePer100m:40});
  // At -10 metres, the final slope is -24 permille.
  assert.deepEqual(estimateCarRoadProfile(points,{anchor:'last'}),{gradePermille:-24,gradeChangePer100m:40});
});

test('degenerate stations cannot identify curvature',()=>{
  const zero=sample(0,0,0), moved=sample(10,12,0);
  assert.equal(estimateCarRoadProfile([zero,moved,zero,moved]),null);
  assert.deepEqual(estimateCarRoadProfile([zero,moved,zero],{curved:false}),{gradePermille:12,gradeChangePer100m:0});
  assert.equal(estimateCarRoadProfile([zero,zero],{curved:false}),null);
  assert.equal(estimateCarRoadProfile([zero,moved,{...moved,zMm:NaN}]),null);
});

test('estimated parameters respect the executable car model limits',()=>{
  const points=[0,10,20,40].map(s=>sample(s,800,500));
  assert.deepEqual(estimateCarRoadProfile(points),{gradePermille:300,gradeChangePer100m:100});
});
