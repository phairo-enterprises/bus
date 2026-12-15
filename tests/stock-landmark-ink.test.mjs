import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {arcadeColors,arcadeFinish,courtyardFinish,courseColors} from '../plate/arcade-palette.js';
import {cabinetHologram} from '../plate/cabinet-hologram.js';
import {restaurantSections} from '../plate/restaurant-sections.js';
import {buildRestaurantSections} from '../plate/restaurant-scene.js';
import {buildHollowCutDetails,WORLD_PLACES,worldSpace} from '../plate/world-landmarks.js';
import * as finishes from '../plate/plate-materials.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const keep=resource=>resource;
function surface(t){
  const ctx={fillRect(){},fillText(){},measureText:()=>({width:40})};
  const original=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document;});
  return new T.Group();
}

test('only the five opaque counter parts regain the original lamp at each stock site',t=>{
  const stage=surface(t),sites=restaurantSections(WORLD_PLACES);
  const colors=new Map(sites.map(s=>[s.id,s.color]));
  const lamp={rat:'orange',house:'blue',halo:'purple',peer:'cyan',spiral:'green',gears:'red'};
  const sections=sites.filter(s=>Object.hasOwn(lamp,s.placeId));
  assert.equal(sections.length,6);
  buildRestaurantSections(T,stage,keep,sections);
  const roles=['dark','enamel','accent','edge','edge','shine'];
  for(const [i,section] of sections.entries()){
    const group=stage.children[i],source=arcadeFinish(section.color),ink=courtyardFinish(arcadeColors[lamp[section.placeId]]);
    assert.equal(group.userData.landmarkId,section.id);
    assert.equal(group.children.length,7);
    assert.ok(group.children[6].isSprite && group.children[6].material.transparent);
    const parts=cabinetHologram(group,1,Infinity,T).parts;
    assert.equal(parts.length,6);
    for(const [index,role] of roles.entries()){
      const glass=index===5,paint=group.children[index].material;
      assert.ok(paint.isMeshBasicMaterial);
      assert.equal(paint.transparent,glass);
      assert.equal(paint.opacity,glass?.8:1);
      assert.equal(paint.depthWrite,!glass);
      assert.equal(paint.color.getHex(),(glass?source:ink)[role],section.id+' '+role);
      assert.equal(parts[index].tint,source[role],section.id+' map '+role);
    }
    assert.equal(section.color,colors.get(section.id));
  }
});

test('a repainted or community site never inherits a stock substitution',t=>{
  const stage=surface(t),sites=restaurantSections(WORLD_PLACES);
  const rat=sites.find(s=>s.placeId==='rat');
  const sections=[{...rat,color:'#719cbd'},{...rat,placeId:'neighbor',id:'restaurant-neighbor'},sites[0]];
  buildRestaurantSections(T,stage,keep,sections);
  for(const [i,site] of sections.entries()){
    const f=arcadeFinish(site.color);
    assert.deepEqual(stage.children[i].children.slice(0,6).map(p=>p.material.color.getHex()),
      [f.dark,f.enamel,f.accent,f.edge,f.edge,f.shine]);
  }
});

test('named exterior posts retain their original projection, indoor and Workshop marks are untouched',t=>{
  const stage=surface(t),cuts=worldSpace.plates.filter(p=>p.supercutId && p.markers?.length);
  buildHollowCutDetails(T,stage,keep,cuts);
  const lookup=new Map(cuts.map(p=>[p.id,p]));
  const posts=stage.children.filter(m=>lookup.get(m.userData.plateId)?.markers.some(p=>p.label===m.name));
  assert.ok(posts.length>0);
  for(const m of posts)m.userData.citySource=lookup.get(m.userData.plateId).supercutId;
  const indoor=posts[0].clone(),custom=posts[0].clone();
  indoor.material=indoor.material.clone();delete indoor.userData.citySource;
  custom.material=custom.material.clone();custom.userData.plateId='custom';
  const glass=posts[0].clone();glass.material=glass.material.clone();glass.material.transparent=true;
  stage.add(indoor,custom,glass);
  const space={plates:[...cuts,{...cuts[0],id:'custom',workshop:true}]};
  finishes.finishWorldMarkers(stage,space);
  for(const m of posts){
    assert.equal(m.material.color.getHex(),arcadeColors.orange);
    assert.equal(cabinetHologram(m,1,Infinity,T).parts[0].tint,courseColors.roomMark);
  }
  for(const m of [indoor,custom,glass])assert.equal(m.material.color.getHex(),courseColors.roomMark);
});
