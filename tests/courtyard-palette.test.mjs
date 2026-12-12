import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {arcadeColors,courtDeck,courtyardFinish,arcadeFinish,authoredTerrainColor,terrainPaint} from '../plate/arcade-palette.js';
import {buildCourt,courtPlate,court} from '../plate/arcade-court.js';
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

test('a clear walking panel covers the recessed deck between the four glazed corners',()=>{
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
  const panes=deck.filter(mesh=>mesh.material.transparent && !mesh.userData.walkGlass);
  assert.equal(panes.length,4);
  assert.equal(deck.length,6);
  const cover=deck.find(m=>m.userData.walkGlass);
  assert.ok(cover.material.transparent && !cover.material.depthWrite && cover.material.depthTest);
  assert.ok(cover.material.opacity>0 && cover.material.opacity<glass.opacity);
  assert.equal(cover.geometry.index.count,30);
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
    const corner=(i<4||i>=20)&&(j<4||j>=12);
    assert.equal(hits.length,corner?1:2,'one visible surface, with recessed backing under the walkway only');
    const {object,point}=hits[0];
    assert.equal(point.y,-floor);
    assert.ok(object.material.transparent);
    if(corner){assert.ok(panes.includes(object));continue;}
    assert.equal(object,cover);
    const backing=hits[1];assert.equal(backing.object,body);
    assert.ok(Math.abs(point.y-backing.point.y-court.radius/4)<.0001);
    assert.ok(backing.face.normal.equals(new T.Vector3(0,1,0)),'A single supporting plane spans the colored seams');
    tones.add(new T.Color().fromBufferAttribute(body.geometry.attributes.color,backing.face.a).getHex());
  }
  assert.ok(tones.size>=4);
  // A backing visible from overhead can disappear behind a panel seam at
  // the avatar eye. Check the ordinary Start and both ends of the center lane.
  const sight=new T.Raycaster();
  for(const z of [116,231,minZ+1,maxZ-1]){
    sight.ray.origin.set(390,-floor+court.radius,z);
    for(let t=minZ+2;t<maxZ;t+=3){
      ray.ray.origin.set(390,5,t);
      const [{point}]=ray.intersectObject(body);
      sight.ray.direction.subVectors(point,sight.ray.origin).normalize();
      const hit=sight.intersectObject(body)[0];
      assert.ok(hit && hit.point.distanceTo(point)<.001,'No clipped floor from z='+z+' to '+t);
    }
  }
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

test('stock approaches use one clear sheet per plate above a sealed frame, including sloping and split paths',()=>{
  const names=['peer-walk','arcade-gallery-ramp','creator-souls-approach','newsroom-walk','museum-halo-dock'];
  for(const name of names){
    const p=worldSpace.plates.find(plate=>plate.id===name),record=structuredClone(p);
    const stage=new T.Group();buildPaving(T,stage,x=>x,{plates:[p]});
    assert.deepEqual(p,record);stage.updateMatrixWorld(true);
    const deck=stage.children.filter(o=>o.userData.surveySurface);
    const panes=deck.filter(o=>o.userData.walkGlass);
    assert.equal(panes.length,1);
    const [cap]=panes;
    assert.equal(cap.material.color.getHex(),terrainPaint(p));
    assert.ok(cap.material.transparent && !cap.material.depthWrite && cap.material.opacity>0 && cap.material.opacity<1);
    assert.equal(cap.geometry.index.count,6*(deck.length-1));
    const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0));
    for(let i=0;i<13;i++){
      const u=(i+.19)/13,v=(12.71-i)/13;
      ray.ray.origin.set(p.minX+(p.maxX-p.minX)*u,100,p.minZ+(p.maxZ-p.minZ)*v);
      const hits=ray.intersectObjects(deck);
      assert.equal(hits.length,2,name);assert.equal(hits[0].object,cap);
      const top=-p.floor-(p.gradeX??0)*u-(p.gradeZ??0)*v;
      assert.ok(Math.abs(hits[0].point.y-top)<.0001,name);
      assert.ok(hits[1].object.material.depthWrite && !hits[1].object.material.transparent);
      assert.ok(Math.abs(top-hits[1].point.y-Math.min(court.radius/4,p.thickness/3))<.0001);
    }
    const changed=new T.Group();
    buildPaving(T,changed,x=>x,{plates:[{...p,color:0xabc123}]});
    assert.ok(changed.children.every(mesh=>!mesh.userData.walkGlass && !mesh.material.transparent));
  }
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
