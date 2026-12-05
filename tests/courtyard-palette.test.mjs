import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {arcadeColors,arcadeFinish,authoredTerrainColor,terrainPaint} from '../plate/arcade-palette.js';
import {courtPlate} from '../plate/arcade-court.js';
import {addTerrainPreviews} from '../plate/terrain-preview.js';
import {buildPaving,worldSpace} from '../plate/world-landmarks.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const rgb=color=>[color>>16,(color>>8)&255,color&255];

test('the courtyard crossing and destination footing stay solid between the smoked observation panes',()=>{
  const rim=worldSpace.plates.find(p=>p.region==='mountain-rim');
  const basin=worldSpace.plates.find(p=>p.region==='basin-skin');
  const board=worldSpace.plates.find(p=>p.region==='spiral-boards');
  const footing=worldSpace.plates.find(p=>!p.region && p.id!==courtPlate.id);
  const stage=new T.Group();
  buildPaving(T,stage,resource=>resource,{plates:[courtPlate,footing,rim,basin,board]});
  const materialsFor=id=>stage.children.filter(mesh=>mesh.userData.plateId===id && mesh.material.vertexColors).map(mesh=>mesh.material);
  const [glass]=materialsFor(basin.id);
  assert.equal(glass.color.getHex(),terrainPaint(basin));
  assert(glass.transparent && glass.depthTest && !glass.depthWrite);
  assert(glass.opacity>=.8 && glass.opacity<1);
  const [ridge]=materialsFor(rim.id);
  assert.equal(ridge.color.getHex(),terrainPaint(rim));
  assert.notEqual(ridge.color.getHex(),glass.color.getHex());
  const preview=new T.Group();
  addTerrainPreviews(T,preview,resource=>resource,[{kind:'enclosure',plates:[rim]}]);
  assert(preview.children.length && preview.children.every(mesh=>mesh.material.opacity===glass.opacity));
  const solid=m=>m.opacity===1 && m.depthWrite && !m.transparent;
  assert(stage.children.some(mesh=>mesh.userData.plateId===board.id && solid(mesh.material)));
  const foot=materialsFor(footing.id);
  assert(foot.length && foot.every(solid));
  const tiles=stage.children.filter(mesh=>mesh.userData.plateId===courtPlate.id);
  const panes=tiles.filter(mesh=>mesh.material.transparent);
  assert.equal(panes.length,4);
  assert(tiles.length-panes.length>4*panes.length);
  const opaque=tiles.filter(mesh=>solid(mesh.material));
  assert.equal(new Set(opaque.map(mesh=>mesh.material)).size,1);
  const checks=new Set(opaque.map(mesh=>mesh.geometry));
  assert.equal(checks.size,2);
  const channels=[...checks].map(geometry=>{
    const attr=geometry.attributes.color;
    return rgb(new T.Color().fromBufferAttribute(attr,0).getHex());
  });
  assert(Math.abs(channels[0][1]-channels[1][1])>=16);
  for(const [red,green,blue] of channels)assert(blue>green && green>red);
  for(const pane of panes){
    const {x,z}=pane.position,{x:w,z:d}=pane.scale;
    assert(x-w/2===courtPlate.minX || x+w/2===courtPlate.maxX);
    assert(z-d/2===courtPlate.minZ || z+d/2===courtPlate.maxZ);
    assert.equal(pane.material.opacity,glass.opacity);
  }
  const painted=new T.Group();
  buildPaving(T,painted,resource=>resource,{plates:[courtPlate],paving:[0x334455,0x667788,0x123456,0xabcdef]});
  assert(painted.children.every(mesh=>solid(mesh.material)));
  assert.deepEqual(new Set(painted.children.map(mesh=>mesh.material.color.getHex())),new Set([0x334455,0x667788]));
});

test('the undercourt descent retains its authored grade and top-face color through the stream handoff',()=>{
  const slope=worldSpace.plates.find(p=>p.id==='basin-court-descent');
  const resident=new T.Group(),preview=new T.Group(),keep=resource=>resource;
  buildPaving(T,resident,keep,{plates:[slope]});
  addTerrainPreviews(T,preview,keep,[{kind:'enclosure',plates:[slope]}]);
  function top(mesh){
    const geometry=mesh.geometry,n=geometry.attributes.normal,c=geometry.attributes.color;
    for(const i of geometry.index.array)if(n.getY(i)>.8){
      return new T.Color().fromBufferAttribute(c,i).multiply(mesh.material.color);
    }
    assert.fail('missing descent surface');
  }
  const live=top(resident.children.find(mesh=>mesh.material.transparent));
  const distant=top(preview.children[0]);
  assert.deepEqual(rgb(live.getHex()),rgb(distant.getHex()));
  assert.notEqual(live.getHex(),terrainPaint(slope));
  const bowl=worldSpace.plates.find(p=>p.region==='basin-skin');
  assert.ok(rgb(terrainPaint(slope))[1]-rgb(terrainPaint(bowl))[1]>=30);
});

test('cabinet enamel reflects the lamp family and the courtyard keeps its regional and custom paint',()=>{
  const orange=arcadeFinish(arcadeColors.orange),yellow=arcadeFinish(arcadeColors.yellow);
  const [r,g,b]=rgb(orange.enamel);
  assert(r>g && g>b);
  const [yr,yg,yb]=rgb(yellow.enamel);
  assert(Math.min(yr,yg)>yb);
  assert.equal(orange.lamp,arcadeColors.orange);
  assert.equal(yellow.lamp,arcadeColors.yellow);
  const color=region=>rgb(terrainPaint({region,color:authoredTerrainColor(region)}));
  const ochre=color('ochre-basin'),quarry=color('west-quarry');
  assert(ochre[0]>ochre[1] && ochre[1]>ochre[2]);
  assert(quarry[1]>Math.max(quarry[0],quarry[2]));
  const west=color('west-roof-ward'),east=color('east-roof-ward');
  assert(Math.min(west[1],west[2])>west[0]);
  assert(east[0]>east[1] && east[1]>east[2]);
  assert.equal(terrainPaint({region:'west-roof-ward',color:0xaa389c}),0xaa389c);
  assert.equal(terrainPaint({region:'west-quarry',color:0xaa389c}),0xaa389c);
});
