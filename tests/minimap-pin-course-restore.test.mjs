import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {ZERO_MAPS} from '../plate/zero-maps.js';
import {addDepthCourse} from '../plate/course-slope.js';
import {createPinMapFrame} from '../plate/pin-map-frame.js';
import {createMinimapPins} from '../plate/minimap-pins.js';
import {acceptPinSet,openMinimapPinControls} from '../plate/minimap-pin-controls.js';
import {unitsPerMetre as unit} from '../plate/community-geometry.js';
import '../plate/observation-map.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const maps=['lacks-momentum','mark-bridge'],hash=rows=>createHash('sha256').update(JSON.stringify(rows)).digest('hex');
function course(t,mapId){
  const map=ZERO_MAPS.find(m=>m.id===mapId),stage=new T.Group(),owned=new Set(),west=mapId===maps[0];
  addDepthCourse(T,stage,resource=>{owned.add(resource);return resource;},map.depthCourse);
  t.after(()=>{for(const resource of owned)resource.dispose();});
  stage.updateMatrixWorld(true);
  const ground=id=>map.depthCourse.plates.find(p=>p.id===id).floor;
  const primary={x:map.spawn[0]/unit,y:(16-map.spawn[1])/unit,z:0};
  const snapshot={primary,cameraBasis:{eye:{x:map.spawn[0],y:16-map.spawn[1],z:-40},
    right:{x:1,y:0,z:0},up:{x:0,y:1,z:0},forward:{x:0,y:0,z:1}}};
  const watch={id:'watch',mapId,name:'Watch',type:'directional',enabled:true,
    position:{x:west?780:775,y:60-ground(west?'momentum-west-lip':'bridge-crown-north'),z:west?96:-104},
    yaw:west?Math.PI/2:0,pitch:-.2,roll:.02,reach:260};
  const compass={id:'compass',mapId,name:'Compass',type:'point',enabled:true,
    position:west?{x:320,y:55-ground('momentum-first-rise'),z:-101}:{x:343,y:24-ground('bridge-west-pier'),z:-120},
    yaw:.8,pitch:0,roll:0,reach:90};
  const reference=createMinimapPins();
  reference.importPin(watch);reference.importPin(compass);
  reference.importPin({...watch,id:'disabled',name:'Disabled',enabled:false,yaw:watch.yaw+Math.PI});
  reference.setAngle(mapId,west?1.3:2.1);
  const capture=(store,prepare)=>{
    const angle=store.angle(mapId),basis=ObservationMap.cameraFor(snapshot,false,angle);
    const sample=prepare(map,primary,store.forMap(mapId),()=>[{model:stage}],{basis,compact:true,actorColor:0xffffff});
    // Compare every lit fragment in order, including clipping and material paint.
    // Faint local portraits follow the display camera and are a separate layer.
    return sample.geometry.filter(f=>f.layer==='pin').map(f=>[f.mesh.userData.plateId,
      f.primitive,f.color,f.opacityScale,f.points]);
  };
  return {map,watch,reference,capture,snapshot,landmark:west?'momentum-skipping-stone':'bridge-crown-south',
    pointLandmark:west?'momentum-first-island':'bridge-west-pier'};
}

test('keep, replace, reopen and turn select exact authored fragments with independent map bearings',t=>{
  const rows=new Map(),storage={get length(){return rows.size;},key:i=>[...rows.keys()][i],
    getItem:k=>rows.get(k)??null,setItem:(k,v)=>rows.set(k,v),removeItem:k=>rows.delete(k)};
  const reopen=()=>createMinimapPins({storage}),prepare=createPinMapFrame(T);
  const sources=maps.map(id=>course(t,id)),editor=reopen();
  for(const {watch} of sources)editor.importPin({...watch,yaw:watch.yaw+Math.PI});
  const restored=[];
  for(const [index,source] of sources.entries()){
    const {map,watch,reference,capture,snapshot,landmark,pointLandmark}=source;
    const before=structuredClone(snapshot),mapId=map.id,other=maps[1-index];
    const originalOther=reopen().exportSet(other),expected=capture(reference,createPinMapFrame(T));
    const packet=JSON.parse(JSON.stringify(reference.exportSet(mapId)));
    const choose=choice=>{
      let page;
      const target=reopen();
      acceptPinSet({mapId,store:target,packet,currentMap:()=>map.id,show:next=>page=next,back:assert.fail,done:()=>{}});
      assert.equal(page.id,'minimap-pin-conflict');
      page.items.find(item=>item.id===choice).run();
    };
    choose('keep');
    const kept=capture(reopen(),prepare);
    assert.ok(!kept.some(row=>row[0]===landmark));assert.ok(kept.some(row=>row[0]===pointLandmark));
    choose('replace');
    const a=reopen(),actual=capture(a,prepare);
    assert.deepEqual(a.exportSet(mapId),packet);
    assert.deepEqual(actual,expected);
    assert.ok(actual.some(row=>row[0]===landmark));assert.ok(actual.some(row=>row[0]===pointLandmark));
    assert.ok(actual.every(row=>row[3]===1));
    let page;
    openMinimapPinControls({store:a,pose:()=>({...watch,map}),show:next=>page=next,back:assert.fail,onError:assert.fail});
    const press=id=>action(id).run(),action=id=>page.items.find(item=>item.id===id);
    const camera=()=>ObservationMap.cameraFor(snapshot,false,a.angle(mapId));
    const fixed=camera();
    press('rotate-right');
    assert.notDeepEqual(camera().forward,fixed.forward);assert.equal(a.exportPin(mapId,'watch').yaw,watch.yaw);
    assert.deepEqual(capture(reopen(),prepare),expected);
    const angle=a.angle(mapId);
    press('edit');press('pin-watch');press('right');
    const changed=capture(reopen(),prepare);
    assert.notEqual(hash(changed),hash(expected));assert.equal(reopen().angle(mapId),angle);
    assert.deepEqual(reopen().exportPin(mapId,'compass'),packet.pins[1]);
    assert.deepEqual(reopen().exportSet(other),originalOther);assert.deepEqual(snapshot,before);
    restored.push(changed);
    t.diagnostic(JSON.stringify({mapId,kept:kept.length,reopened:actual.length,turned:changed.length,
      exact:hash(expected),afterTurn:hash(changed),plates:[...new Set(expected.map(row=>row[0]))]}));
  }
  for(const [i,{capture}] of sources.entries())assert.deepEqual(capture(reopen(),prepare),restored[i]);
});
