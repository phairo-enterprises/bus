import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {DEV_SPIRAL_LEVELS,spiralPlates} from '../plate/dev-spiral-path.js';
import {basinPlates} from '../plate/world-basin.js';
import {createVoidSky,createVoidStars} from '../plate/world-stars.js';
import {createVisionVolume,visionWallRadius} from '../plate/vision-volume.js';
import {plateContains,plateFloorAtFixed,plateAtFixed,supportBelow} from '../plate/tectonic-plates.js';
import {worldToPlate,worldSpace} from '../plate/world-landmarks.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {BASIS_SCALE,PLATE_SCALE} from '../plate/plate-movement.js';
const scale=PLATE_SCALE,world={space:worldSpace};
const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

test('the five widening spiral turns share exact endpoints, deck widths and integer contact heights',()=>{
  const center=DEV_SPIRAL_LEVELS[0].start,ends=[];
  assert.deepEqual(center,worldToPlate(0,0,0));
  for(const [i,level] of DEV_SPIRAL_LEVELS.entries()){
    const p=spiralPlates[i];
    if(i)assert.deepEqual(level.start,DEV_SPIRAL_LEVELS[i-1].finish);
    for(const v of [level.start,level.finish]){
      assert(plateContains(p,v.x*scale,v.z*scale,scale));
      assert.equal(plateFloorAtFixed(p,v.x*scale,v.z*scale,scale),v.y*scale);
    }
    if(level.start.z<center.z && level.finish.z===center.z && level.finish.x>center.x)ends.push(level.finish.x-center.x);
  }
  assert.equal(ends.length,5);
  for(let i=2;i<ends.length;i++)assert(ends[i]-ends[i-1]>ends[i-1]-ends[i-2]);
  const p=spiralPlates.at(-14),probe={x:p.minX,y:p.floor-5,z:p.minZ};
  assert(!plateContains(p,probe.x,probe.z));
  assert.equal(supportBelow({space:{plates:[p]}},probe),null);
});

test('the enclosing bowl catches the sphere across the former open space and ends at its underside',()=>{
  const point=worldToPlate(81,0,51),game=createPlateGame();
  game.start({mode:'play'});
  assert(game.placeActor(point,{arrival:true}));
  let frame;
  for(let i=0;i<4200;i++){
    game.step();frame=game.getState();
    if(frame.actor.grounded)break;
  }
  const panel=plateAtFixed({space:{plates:basinPlates}},point.x*scale,point.z*scale,scale);
  assert(panel);
  assert(frame.actor.grounded);
  assert.equal(frame.actor.y*scale,plateFloorAtFixed(panel,point.x*scale,point.z*scale,scale));
  assert.equal(supportBelow(world,{...point,y:frame.actor.y+panel.thickness+1}),null);
  assert(visionWallRadius(world)<worldSpace.width);
});

test('a runner can leave the center and clear the authored shelves and mountain before the first bend',()=>{
  const game=createPlateGame(null,{cameraBasis:()=>({rightX:BASIS_SCALE,rightZ:0})});
  game.start({mode:'play'});game.placeActor(DEV_SPIRAL_LEVELS[0].start,{arrival:true});game.press('right');
  const bend=DEV_SPIRAL_LEVELS.find(level=>level.start.z!==level.finish.z).start;
  let actor=game.getState().actor,highest=actor.y;
  for(let i=0;i<12000 && actor.x<bend.x;i++){
    game.step();actor=game.getState().actor;highest=Math.min(highest,actor.y);
  }
  assert(actor.x>=bend.x && actor.grounded);
  assert.equal(actor.y,bend.y);
  assert(highest<worldToPlate(0,90,0).y);
});

test('the same world cells supply both sky hemispheres, with quiet colour intervals and indexed sky facets',()=>{
  const origin={x:600,y:0,z:320},a=createVoidStars(),b=createVoidStars();
  const quiet=a.sample(origin,50),active=a.sample(origin,8);
  assert(quiet.length>60 && quiet.some(p=>p.y>.5) && quiet.some(p=>p.y<-.5));
  assert(quiet.every(p=>p.ink<3) && active.some(p=>p.ink>=3));
  assert.deepEqual(b.sample(origin,8),active);
  const nearby=b.sample({...origin,x:origin.x+200},8);
  assert.notDeepEqual(nearby,active);
  const actor={...origin,lookX:0,lookZ:1},volume=createVisionVolume(T);
  volume.update(actor,world);
  const sky=createVoidSky(T,x=>x,volume);
  sky.update(actor,8);
  const {geometry,material}=sky.points;
  assert(sky.points.isMesh && !sky.points.isPoints && material.isMeshBasicMaterial);
  assert.equal(material.map,null);
  assert.equal(material.depthWrite,false);
  assert.equal(sky.points.renderOrder,-1999);
  assert.equal(geometry.drawRange.count%6,0);
  assert(geometry.drawRange.count/6>20);
  assert.deepEqual([...geometry.index.array.subarray(0,6)],[0,1,2,0,2,3]);
  const at=i=>new T.Vector3().fromBufferAttribute(geometry.attributes.position,i);
  assert(new T.Triangle(at(0),at(1),at(2)).getArea()>0);
  assert(new T.Triangle(at(0),at(2),at(3)).getArea()>0);
});

test('sky uploads retain each pending prefix through skipped draws, empty skies and cell crossings',()=>{
  let limit,seen;
  const volume={origin:new T.Vector3(),radiusMetres:()=>200,
    skyPoint(direction){return seen++<limit?direction:null;}};
  const sky=createVoidSky(T,x=>x,volume),actor={lookX:1,lookZ:0};
  const {geometry}=sky.points,{position,color}=geometry.attributes;
  const copies=new Map();
  function upload(attr){
    if(!copies.has(attr))copies.set(attr,attr.array.slice());
    else{
      const range=attr.updateRange;
      assert.equal(range.offset,0);
      copies.get(attr).set(range.count<0?attr.array:attr.array.subarray(0,range.count));
      range.count=-1;
      assert.deepEqual(copies.get(attr),attr.array);
    }
  }
  function sample(x,seconds,count,positions,colors){
    // Only complete quads can land in the upload. The next one is clipped.
    volume.origin.x=x;seen=0;limit=4*count+3;
    sky.update(actor,seconds);
    assert.deepEqual(geometry.drawRange,{start:0,count:count*6});
    assert.equal(position.updateRange.count,positions*12);
    assert.equal(color.updateRange.count,colors*12);
  }
  sample(-1,null,5,5,5);
  upload(position);upload(color); // Initial r128 allocation retains the range.
  sample(0,5,1,5,5);
  upload(position);upload(color);
  sample(1,6,23,23,23);
  upload(position); // A later color upload still needs all 23 stars.
  sample(179999,7,2,2,23);
  sample(180000,8,0,2,23);
  sample(180001,9,6,6,23);
  upload(position);upload(color);
  const versions=[position.version,color.version];
  sky.update(actor,9);
  assert.deepEqual([position.version,color.version],versions);
  sample(180002,null,1,1,1);
  upload(position);upload(color);
});

test('showers change between bursts and leave the fixed stars alone throughout the quiet interval',()=>{
  const origin={x:600,y:0,z:320},field=createVoidStars();
  const fixed=field.sample(origin,null);
  for(let second=18;second<84;second++)assert.strictEqual(field.sample(origin,second),fixed);
  const first=field.sample(origin,8),next=field.sample(origin,92);
  assert.notDeepEqual(next,first);
  assert.deepEqual(field.sample(origin,null),fixed);
  let streak=false,upperColor=false,lowerColor=false;
  for(let tick=0;tick<18*24;tick++){
    const points=field.sample(origin,tick/24);
    streak ||= points.length>fixed.length;
    upperColor ||= points.some(p=>p.y>0 && p.ink>=3);
    lowerColor ||= points.some(p=>p.y<0 && p.ink>=3);
  }
  assert(streak && upperColor && lowerColor);
});
