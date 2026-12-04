import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {arcadeColors,arcadeFinish,authoredTerrainColor,enclosureColor,terrainPaint} from '../plate/arcade-palette.js';
import {courtPlate} from '../plate/arcade-court.js';
import {buildPaving,worldSpace} from '../plate/world-landmarks.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const rgb=color=>[color>>16,(color>>8)&255,color&255];

test('the checker floor, mountain rim, and basin share blue-gray glass in the playable scene',()=>{
  const rim=worldSpace.plates.find(p=>p.region==='mountain-rim');
  const basin=worldSpace.plates.find(p=>p.region==='basin-skin');
  const stage=new T.Group();
  buildPaving(T,stage,resource=>resource,{plates:[courtPlate,rim,basin]});
  const materialsFor=id=>stage.children.filter(mesh=>mesh.userData.plateId===id && mesh.material.vertexColors).map(mesh=>mesh.material);
  const [glass]=materialsFor(basin.id);
  assert.equal(glass.color.getHex(),enclosureColor);
  assert(glass.transparent && glass.depthTest && !glass.depthWrite);
  assert(glass.opacity>.5 && glass.opacity<.8);
  assert(materialsFor(rim.id).includes(glass));
  const checks=new Set(materialsFor(courtPlate.id));
  assert(checks.has(glass));
  assert.equal(checks.size,2);
  for(const material of checks){
    const [red,green,blue]=rgb(material.color.getHex());
    assert(blue>green && green>red && blue<80);
    assert.equal(material.opacity,glass.opacity);
  }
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
  assert.equal(terrainPaint({region:'west-quarry',color:0xaa389c}),0xaa389c);
});
