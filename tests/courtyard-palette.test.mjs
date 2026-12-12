import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {arcadeColors,courtDeck,courtyardFinish,arcadeFinish,authoredTerrainColor,terrainPaint} from '../plate/arcade-palette.js';
import {buildCourt,courtPlate} from '../plate/arcade-court.js';
import {addTerrainPreviews} from '../plate/terrain-preview.js';
import {graphicsEdition,setGraphicsEdition,lightEnamelFacet} from '../plate/graphics-edition.js';
import {buildPaving,worldSpace} from '../plate/world-landmarks.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const rgb=color=>[color>>16,(color>>8)&255,color&255];

test('stock approaches stay saturated without mutating the original plate or changing custom enamel',()=>{
  const regions=['starting-district','creator-walk','museum-dock','hollow-soul-crosswell','hollow-soul-tinwater','basin-skin'];
  const plates=worldSpace.plates.filter(p=>regions.includes(p.region));
  assert.deepEqual(new Set(plates.map(p=>p.region)),new Set(regions));
  for(const p of plates){
    const source=p.color,channels=rgb(terrainPaint(p));
    assert.ok(Math.max(...channels)-Math.min(...channels)>110,p.id);
    assert.equal(p.color,source);
    assert.equal(terrainPaint({...p,color:0x8d7284}),0x8d7284);
    assert.equal(terrainPaint({...p,workshop:true}),source);
    if(p.region==='starting-district' && p.color!==0x4a6170)
      assert.equal(terrainPaint({...p,color:0x4a6170}),0x4a6170);
  }
});

test('4.0 and 5.0 switch the lighting on the same streamed geometry and restore the original vertex colors',()=>{
  const original=graphicsEdition();
  const batch={kind:'enclosure',plates:[worldSpace.plates.find(p=>p.region==='mountain-rim')]};
  function sample(edition){
    setGraphicsEdition(edition);
    const stage=new T.Group();
    addTerrainPreviews(T,stage,resource=>resource,[batch]);
    const geometry=stage.children[0].geometry;
    return {positions:geometry.attributes.position.array,paint:geometry.attributes.color.array};
  }
  try{
    const reference=sample('4.0');
    const neutral=lightEnamelFacet(new T.Color(1,1,1),0,-1,0);
    assert.deepEqual(neutral.toArray(),[.58,.58,.58]);
    const next=sample('5.0');
    assert.deepEqual(next.positions,reference.positions);
    assert.notDeepEqual(next.paint,reference.paint);
    const shade=lightEnamelFacet(new T.Color(1,1,1),0,-1,0);
    assert.ok(shade.b>shade.r);
    assert.equal(sample('4.0').paint,reference.paint);
  }finally{setGraphicsEdition(original);}
});

test('a single untextured deck fills the original court around four glazed corners',()=>{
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
  const basinPatch=worldSpace.plates.filter(p=>/^basin-panel-[1-3]-[1-3]$/.test(p.id));
  assert.equal(basinPatch.length,9);
  assert.equal(new Set(basinPatch.map(terrainPaint)).size,9);
  const preview=new T.Group();
  addTerrainPreviews(T,preview,resource=>resource,[{kind:'enclosure',plates:[rim]}]);
  assert(preview.children.length && preview.children.every(mesh=>mesh.material.opacity===glass.opacity));
  const solid=m=>m.opacity===1 && m.depthWrite && !m.transparent;
  assert(stage.children.some(mesh=>mesh.userData.plateId===board.id && solid(mesh.material)));
  const foot=materialsFor(footing.id);
  assert(foot.length && foot.every(solid));
  const deck=stage.children.filter(mesh=>mesh.userData.plateId===courtPlate.id);
  const panes=deck.filter(mesh=>mesh.material.transparent);
  assert.equal(panes.length,4);
  assert.equal(deck.length,5);
  const body=deck.find(mesh=>solid(mesh.material));
  assert.equal(body.material.color.getHex(),courtDeck);
  assert.ok(!body.material.map && !body.geometry.attributes.uv && !body.reliefLod);
  stage.updateMatrixWorld(true);
  const {minX,maxX,minZ,maxZ,floor}=courtPlate;
  const w=(maxX-minX)/6,d=(maxZ-minZ)/4;
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0));
  const tones=new Set();
  for(let i=0;i<24;i++)for(let j=0;j<16;j++){
    ray.ray.origin.set(minX+(i+.42)*w/4,5,minZ+(j+.29)*d/4);
    const hits=ray.intersectObjects(deck);
    assert.equal(hits.length,1,'every point on the deck has exactly one upper surface');
    const {object,point,face}=hits[0];
    assert.equal(point.y,-floor);
    const corner=(i<4||i>=20)&&(j<4||j>=12);
    assert.equal(object.material.transparent,corner);
    if(!corner)tones.add(new T.Color().fromBufferAttribute(object.geometry.attributes.color,face.a).getHex());
  }
  assert.equal(tones.size,1);
  for(const pane of panes){
    const {min,max}=new T.Box3().setFromObject(pane);
    assert(min.x===minX || max.x===maxX);
    assert(min.z===minZ || max.z===maxZ);
    assert(Math.abs(max.x-min.x-w)<.0001 && Math.abs(max.z-min.z-d)<.0001);
    assert.equal(pane.material.opacity,glass.opacity);
    assert.equal(pane.material.depthWrite,false);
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

test('the courtyard uses entrance colors and preserves authored games and explicit workshop paint',()=>{
  const orange=arcadeFinish(arcadeColors.orange),yellow=arcadeFinish(arcadeColors.yellow);
  const [r,g,b]=rgb(orange.enamel);
  assert(r>g && g>b);
  const [yr,yg,yb]=rgb(yellow.enamel);
  assert(Math.min(yr,yg)>yb);
  assert.equal(orange.lamp,arcadeColors.orange);
  assert.equal(yellow.lamp,arcadeColors.yellow);
  const color=region=>rgb(terrainPaint({region,color:authoredTerrainColor(region)}));
  const ochre=color('ochre-basin'),quarry=color('west-quarry');
  assert.deepEqual(ochre,rgb(courtyardFinish(arcadeColors.orange).enamel));
  for(const name of ['red','orange','yellow','green','cyan','blue','purple']){
    const ink=arcadeColors[name],finish=courtyardFinish(ink);
    assert.equal(finish.lamp,ink);
    for(const paint of [finish.dark,finish.enamel,finish.edge]){
      const lit=rgb(paint),peak=Math.max(...lit);
      assert.ok(peak>0);
      assert.ok(lit.every((channel,i)=>Math.abs(channel/peak-rgb(ink)[i]/255)<.005),name+' preserves lamp hue');
    }
  }
  assert(quarry[1]>Math.max(quarry[0],quarry[2]));
  const west=color('west-roof-ward'),east=color('east-roof-ward');
  assert(Math.min(west[1],west[2])>west[0]);
  assert(Math.min(east[0],east[2])>east[1]);
  const routes=['court-link','spiral-walk','peer-walk','house-walk','city-spine','halo-walk','gears-walk'];
  assert.equal(new Set(routes.map(id=>terrainPaint({id,region:'concourse',color:authoredTerrainColor('concourse')}))).size,routes.length);
  assert.equal(terrainPaint({id:'court-link',region:'concourse',color:0xaa389c}),0xaa389c);
  const court=new T.Group();
  buildCourt(T,court,resource=>resource,new T.BoxGeometry());
  const fins=court.children.filter(mesh=>mesh.children.some(part=>part.glassLod));
  for(const bank of [-14,796]){
    const row=fins.filter(mesh=>mesh.position.x===bank);
    assert.equal(row.length,5);
    assert.equal(new Set(row.map(mesh=>mesh.children[0].material.color.getHex())).size,5);
  }
  assert.equal(terrainPaint({region:'west-roof-ward',color:0xaa389c}),0xaa389c);
  assert.equal(terrainPaint({region:'west-quarry',color:0xaa389c}),0xaa389c);
});
