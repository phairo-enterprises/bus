import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {indexStartingFaces,localStartingFaces,orderStartingFaces} from '../plate/canvas-starting-order.js';
import {createTileField} from '../plate/sky-tiles.js';
import {mountRegisteredSurvey} from '../plate/survey-stage.js';
import {recoveredJungle} from '../plate/recovered-jungle.js';
import {jungleRace} from '../plate/shared-jungle.js';
import {mountStartingBlocks} from '../plate/starting-blocks.js';
import {mountSurvey,surveyedTerrain} from '../plate/recovered-terrain.js';
import {survey} from '../plate/recovered-blocks.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const order=queue=>orderStartingFaces(queue,1280,720);
const triangle=(startingFace,x=0,y=0,size=20)=>({startingFace,p:{x,y},q:{x:x+size,y},r:{x,y:y+size}});

test('ordinary surfaces, disjoint projections and unrelated floors retain the original queue',()=>{
  const mark=triangle(1,2,2,4),floor=triangle(-1);
  for(const queue of [
    [],[triangle(),triangle()],[triangle(),floor],[floor,mark],[mark,triangle(-2)],
    [triangle(1,15,15),floor],[mark,triangle(),floor],[mark,triangle(2),floor]
  ])assert.equal(order(queue),queue);
  const wall=triangle(undefined,80,80),masks=[{}];
  mark.masks=masks;
  const queue=[mark,wall,floor],paint=order(queue);
  assert.deepEqual(paint,[wall,floor,mark]);
  assert.deepEqual(queue,[mark,wall,floor]);
  assert.equal(paint[2].masks,masks);
});

function indexed(object){
  const {geometry}=object,pos=geometry.getAttribute('position');
  const points=Array.from({length:pos.count},(_,i)=>new T.Vector3().fromBufferAttribute(pos,i));
  return {object,points,indices:geometry.index?.array??points.map((_,i)=>i)};
}

function registered(){
  const {lineup}=survey,course={lineup,space:surveyedTerrain().space};
  const root=new T.Group(),own=x=>x;
  mountSurvey(T,root,own,false);
  const basin=indexed(root.children.find(o=>o.name==='Super S9 / basin'));
  const marks=indexed(mountStartingBlocks(T,root,own,lineup.seats));
  indexStartingFaces(T,[marks,basin],course);
  return {marks,basin,course};
}

test('a coincident foreign plane cannot acquire the contact order',()=>{
  const {marks,basin,course}=registered();
  const i=basin.startingFaces.findIndex(key=>key<0);
  assert.ok(i>=0);
  const duplicate={object:{userData:{surveySurface:true}},
    points:basin.points.slice(3*i,3*i+3).map(p=>p.clone()),indices:[0,1,2]};
  indexStartingFaces(T,[marks,basin,duplicate],course);
  assert.ok(!basin.startingFaces[i] && !duplicate.startingFaces?.[0]);
  const queue=[triangle(1),triangle(duplicate.startingFaces?.[0]),triangle(basin.startingFaces[i])];
  assert.equal(order(queue),queue);
});

// Registered lineup start looking along the basin. Preserve the observed
// follow lens so the support's mean depth falls in front of the glyphs.
function projection(){
  const cam=new T.PerspectiveCamera(52,1280/720,1,393721);
  cam.position.set(323.4501292948304,-197.25423983508182,-4377.054063536014);
  cam.lookAt(cam.position.clone().add(new T.Vector3(-140,0,-1014)));
  cam.updateMatrixWorld();
  const screen=v=>{
    const p=v.clone().applyMatrix4(cam.matrixWorldInverse),d=-p.z;
    p.applyMatrix4(cam.projectionMatrix);
    return {x:640*(1+p.x),y:360*(1-p.y),d};
  };
  function face(item,i){
    const [p,q,r]=[0,1,2].map(j=>screen(item.points[item.indices[i*3+j]]));
    return {p,q,r,d:(p.d+q.d+r.d)/3,startingFace:item.startingFaces[i]};
  }
  function racer(number){
    const {x,y,z}=survey.lineup.seats[number-1];
    const point=screen(new T.Vector3(x,16-Math.floor(y),z));
    const r=16*360*cam.projectionMatrix.elements[5]/point.d;
    return {point,r,d:point.d,item:{ball:true,peer:true}};
  }
  return {face,racer};
}

test('support order restores place 10 and preserves overlapping racers near the basin edge',()=>{
  const {marks,basin}=registered(),{face,racer}=projection();
  const glyph=number=>{
    const ends=marks.object.userData.startingEnds,start=ends[number-2]+16;
    return Array.from({length:ends[number-1]-start},(_,i)=>face(marks,start+i));
  };
  const ten=glyph(10),floor=face(basin,basin.startingFaces.indexOf(-ten[0].startingFace));
  assert.equal(ten.length,28);
  assert.ok(ten.every(mark=>mark.d>floor.d));
  const queue=[...ten,floor].sort((a,b)=>b.d-a.d),before=queue.slice();
  assert.equal(order(queue)[0],floor);
  assert.deepEqual(queue,before);
  const a=racer(80),b=racer(82);
  assert.ok(Math.hypot(a.point.x-b.point.x,a.point.y-b.point.y)<a.r+b.r);
  const edge=glyph(78);
  assert.ok(edge.some(f=>Math.hypot(f.p.x-a.point.x,f.p.y-a.point.y)<a.r));
  assert.ok(edge.every(f=>f.d>a.d) && a.d>b.d && b.d>floor.d);
  assert.equal(order([...edge,floor])[0],floor);
  const crowded=[...edge,a,b,floor].sort((p,q)=>q.d-p.d);
  assert.equal(order(crowded),crowded);
});

test('a registered walk sheet follows the basin and precedes place 10 without admitting coincident surfaces',()=>{
  const {marks,basin,course}=registered(),{face}=projection();
  const ends=marks.object.userData.startingEnds,start=ends[8]+16;
  const key=-marks.startingFaces[start],i=basin.startingFaces.indexOf(key);
  assert.ok(i>=0);
  const material=new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.44,depthWrite:false});
  const sheet=()=>({
    object:{userData:{surveySurface:true,staticGround:true,walkGlass:true},material},
    points:basin.points.slice(3*i,3*i+3).map(p=>p.clone()),indices:[0,1,2]
  });
  const cover=sheet();
  indexStartingFaces(T,[basin,cover,marks],course);
  assert.equal(basin.startingFaces[i],key);
  assert.equal(cover.startingFaces?.[0],key);
  const base=face(basin,i),glass=face(cover,0);
  const digits=Array.from({length:ends[9]-start},(_,k)=>face(marks,start+k)).sort((a,b)=>b.d-a.d);
  assert.ok(digits.every(f=>f.d>base.d));
  assert.equal(base.d,glass.d);
  const queue=[...digits,base,glass],paint=order(queue);
  assert.equal(paint.length,queue.length);
  assert.equal(paint[0],base);
  assert.equal(paint[1],glass);
  assert.deepEqual(paint.slice(2),digits);
  assert.equal(queue[0],digits[0]);
  const wall=triangle(undefined,0,0,4096),blocked=[...digits,wall,base,glass];
  assert.equal(order(blocked),blocked);
  const absent=[...digits];
  assert.equal(order(absent),absent);

  const foreign=sheet();delete foreign.object.userData.walkGlass;
  for(const extra of [foreign,sheet()]){
    indexStartingFaces(T,[basin,cover,extra,marks],course);
    assert.ok(!basin.startingFaces[i] && !cover.startingFaces?.[0] && !extra.startingFaces?.[0]);
  }
  const reversed=sheet();reversed.indices.reverse();
  indexStartingFaces(T,[basin,reversed,marks],course);
  assert.equal(basin.startingFaces[i],key);
  assert.ok(!reversed.startingFaces?.[0]);
  indexStartingFaces(T,[cover,marks],course);
  assert.ok(!cover.startingFaces?.[0]);
});

function portrait(x,y,r=16){
  return {point:{x,y},r,sphere:true,item:{ball:true,peer:true}};
}

test('R11 place 10 remains above the clipped basin behind disjoint peer portraits',()=>{
  // 1280 × 720, paid approach tick 887. Triangle 291 owns (527.5,314.5)
  // at depth 827.9704. The basin behind it is at 829.6695 there, even
  // though the mean depth of the clipped floor triangle is only 706.67.
  const glyph={startingFace:1,d:829.09375,opacity:.84,
    p:{x:528.259757,y:314.386669},q:{x:526.077601,y:313.373684},r:{x:527.052682,y:315.022650}};
  const floor={startingFace:-1,d:706+2/3,opacity:1,masks:[{}],
    p:{x:420.300315,y:239.061063},q:{x:846.143994,y:583.439204},r:{x:978.211504,y:567.916607}};
  const sheet={...floor,opacity:.44};
  const racers=[
    [452.267465,292.468477,806],[496.962654,297.370712,805],
    [446.429592,301.400451,755],[503.385880,308.127991,751],[443.240235,310.901211,709]
  ].map(([x,y,d])=>({...portrait(x,y,16*360/Math.tan(26*Math.PI/180)/d),d,clip:{}}));
  const queue=[glyph,...racers,floor,sheet],before=queue.slice();
  assert.deepEqual(order(queue),[...racers,floor,sheet,glyph]);
  assert.deepEqual(queue,before);
  const blocking=portrait(510,314);
  const blocked=[glyph,...racers,blocking,floor,sheet];
  assert.equal(order(blocked),blocked);
});

test('native peer portraits protect clipped corners, shared pixels and intervening surfaces',()=>{
  const mark=triangle(1,40,40,4),floor=triangle(-1,0,0,120),remote=portrait(250,200);
  const normal=[mark,remote,floor],clip={};
  assert.deepEqual(order(normal),[remote,floor,mark]);
  const protectedOrder=queue=>assert.equal(order(queue),queue);
  // The square corner extends past the sphere radius. The following gap
  // fits inside a single destination pixel at 1280 × 720.
  for(const actor of [{...portrait(59,59),clip},portrait(62.25,42),
    {...remote,sphere:false},{...remote,kind:'pickup'},{...remote,picture:{}},{...remote,shell:[]},
    {...remote,r:NaN},{...remote,item:{ball:true,peer:true,ghost:true}},
    {...remote,item:{...remote.item,centerField:true,centerPitch:2}}]){
    protectedOrder([mark,actor,floor]);
  }
  for(const face of [{...mark,surfaceBands:[{pitch:1,clip}]},{...mark,surfacePitch:2},
    {...mark,item:{centerField:true,centerPitch:2}}])protectedOrder([face,remote,floor]);
  for(const obstruction of [triangle(-2,39,39,20),triangle(undefined,43,39,20),
    {p:{x:0,y:0},q:{x:2,y:2}},{point:{x:180,y:180},r:5}]){
    protectedOrder([mark,obstruction,remote,floor]);
    protectedOrder([mark,remote,obstruction,floor]);
  }
  const near=triangle(1,90,5,3),local=portrait(42,42);
  assert.deepEqual(order([near,mark,local,remote,floor]),[mark,local,remote,floor,near]);
});

const volume={};
const projected=(x,y,d=200)=>({x,y,d,near:1,inside:true,volume});
const ground=(p,q,r)=>({
  p,q,r,startingFace:0,opacity:1,surfacePitch:1,
  item:{centerField:true,centerPitch:2,object:{
    userData:{surveySurface:true,staticGround:true},
    material:{depthWrite:true,depthTest:true,opacity:1,transparent:false}
  }}
});

test('place 12 clears the distant tee triangle at R11 approach tick 773',()=>{
  const mark={startingFace:1,
    p:projected(529.553271,403.229214,718),q:projected(530.098427,406.792653,708),
    r:projected(531.980245,406.812692,708)};
  const tee=ground(projected(765.183351,431.739225,625),projected(774.532252,293.031736,609),
    projected(531.813755,274.276151,846));
  const floor=triangle(-1,500,380,100),peer=portrait(440,310);
  assert.ok(tee.r.x<mark.r.x && tee.p.y>mark.r.y);
  const queue=[mark,peer,tee,floor];
  assert.deepEqual(order(queue),[peer,tee,floor,mark]);
  assert.deepEqual(queue,[mark,peer,tee,floor]);
});

test('native projected ground respects shared cells, near cuts, masks and unrelated contacts',()=>{
  const mark={startingFace:1,p:projected(40,40),q:projected(60,40),r:projected(40,60)};
  const opposite=gap=>ground(projected(60,40+gap),projected(60,60),projected(40+gap,60));
  const floor=triangle(-1,5,5,130),distant=opposite(4);
  const keep=(f,g=distant)=>{const q=[f,g,floor];assert.equal(order(q),q);};
  for(const gap of [-3,0,1,2])keep(mark,opposite(gap));
  assert.deepEqual(order([mark,distant,floor]),[distant,floor,mark]);
  const scaled=[mark,distant,floor];
  assert.equal(orderStartingFaces(scaled,16384,720),scaled);
  for(const extra of [{clip:{}},{masks:[{}]},{surfaceBands:[{}]},{surfacePitch:2},{tile:{}}]){
    keep({...mark,...extra});
    keep(mark,{...distant,...extra});
  }
  for(const changed of [{inside:false},{volume:undefined},{volume:{}},{d:1},{d:.5},{near:2},{x:0}]){
    keep({...mark,p:{...mark.p,...changed}});
    keep(mark,{...distant,p:{...distant.p,...changed}});
  }
  keep(mark,{...distant,startingFace:-2});
  keep(mark,{...distant,startingFace:undefined});
  keep(mark,{...distant,item:{}});
  keep(mark,{...distant,opacity:.44});
  keep(mark,{...distant,q:distant.p});
  for(const key of ['transparent','map','alphaTest','wireframe']){
    const panel=opposite(4);
    panel.item.object.material[key]=true;
    keep(mark,panel);
  }
});

// Reduced to the original projected fragments preserving the R11 Canvas
// result. A coarse search cell does not by itself imply a visible overlap.
test('an edge cell shared with a disjoint portrait at approach tick 773 permits the rim',()=>{
  const rim={startingFace:1,surfacePitch:1,
    p:{x:469.3434918760968,y:422.1579176941949},q:{x:469.5645965002336,y:437.9979386956374},
    r:{x:469.75140721193435,y:421.92007401002047}};
  const runner=portrait(492.83800464178506,404.5461201370328,18.39524941977686);
  const sheet={startingFace:-1,masks:[{}],surfaceBands:[{}],
    p:{x:401.21819455777427,y:296.4154895782729},q:{x:397.03438462220345,y:691.6523730900057},
    r:{x:816.9771050685935,y:723.4348534851047}};
  assert.deepEqual(order([rim,runner,sheet]),[runner,sheet,rim]);
});

test('a mark stopped by a portrait remains a blocker for another mark at tick 854',()=>{
  const corner={x:441.10127415219387,y:245.14317077914748};
  const first={startingFace:2,surfacePitch:1,p:{x:443.36403360883395,y:242.81383537569087},
    q:corner,r:{x:442.72859453296394,y:245.3206580778554}};
  const blocked={startingFace:2,surfacePitch:1,p:{x:440.8746300012923,y:245.3355568865772},
    q:{x:463.00005035648064,y:247.3363620363317},r:corner};
  const runner=portrait(454.642696181062,236.27189692905898,8.852886152546287);
  const sheet={startingFace:-2,masks:[{}],surfaceBands:[{}],
    p:{x:2868.447138165397,y:584.9200171138941},q:{x:440.80138712718946,y:197.37506802566602},
    r:{x:129.5042305034478,y:514.9979990324968}};
  const crowd=[first,blocked,runner,sheet];
  assert.deepEqual(order([first,runner,sheet]),[runner,sheet,first]);
  assert.equal(order(crowd),crowd);
  assert.deepEqual(order([first,blocked,sheet]),[sheet,first,blocked]);
  assert.equal(order(crowd),crowd);
});

test('the packed first numeral keeps its own support through near and middle changes',()=>{
  const stage=new T.Group(),course=recoveredJungle(jungleRace);
  assert.ok(mountRegisteredSurvey(T,stage,x=>x,course,false,true));
  stage.updateMatrixWorld(true);
  const basin=indexed(stage.children.find(m=>m.name==='Super S9 / basin'));
  const marks=indexed(stage.children.find(m=>m.userData.startingEnds));
  const glass=indexed(stage.children.find(m=>m.userData.surveyWalkGlass));
  const items=[marks,basin,glass];
  indexStartingFaces(T,items,course);
  const lookup=localStartingFaces(items);
  const tiles=createTileField(T,stage,new Set(items.map(item=>item.object)),3,()=>({
    screen:new T.Object3D(),limit:512,capture(){},dispose(){}
  }));
  const end=marks.object.userData.startingEnds[0],key=marks.startingFaces[16];
  const top=basin.startingFaces.indexOf(-key),faces=basin.object.geometry.surveyStride/3;
  assert.equal(top%faces,0);
  // Only the two top faces. No wall or underside may inherit the key.
  assert.deepEqual([...basin.startingFaces.slice(top,top+faces)],[-key,-key,...Array(faces-2).fill(0)]);
  try{
    for(const z of [-4768,-4000,-4768]){
      const eye=new T.Vector3(208,-242,z),near=z===-4768;
      tiles.prepare(eye,eye,180,1600,256);
      let digits=0,floors=0,sheets=0;
      const shapes=[];
      tiles.forEachLocal((mesh,ids,{records,kind})=>{
        const geometry=mesh.userData.mapGeometry??mesh.geometry;
        shapes.push(geometry);
        assert.equal(geometry.attributes.position.count,ids.length);
        const keys=lookup(ids,records);
        for(let i=0;i<ids.length;i+=3){
          const source=ids[i]/3,face=keys?.[i/3]??0;
          if(kind==='marks'){
            assert.equal(face,source>=16 && source<end?key:0);
            if(face){digits++;assert.equal(mesh.layers.mask!==1,near);}
          }else{
            const original=kind==='glass'?glass:basin;
            assert.equal(face,original.startingFaces[source]);
            if(face===-key){
              if(kind==='glass')sheets++;
              else floors++;
            }
          }
        }
      });
      assert.equal(digits,end-16);
      assert.equal(floors,2);assert.equal(sheets,2);
      const before=tiles.inspect();
      tiles.prepare(eye,eye,180,1600,256);
      assert.equal(tiles.inspect().generation,before.generation);
      tiles.forEachLocal(mesh=>assert.equal(mesh.userData.mapGeometry??mesh.geometry,shapes.shift()));
      assert.equal(shapes.length,0);
    }
  }finally{tiles.dispose();}
});

test('packed digits only clear map ink behind both views and disjoint survey paint',()=>{
  const eye={x:0,y:0,z:2},lens={x:0,y:0,z:4};
  const local={local:true},point=(x,y,z=1)=>({...projected(x,y),wx:x,wy:y,wz:z});
  const digit={startingFace:1,item:local,surfacePitch:2,p:point(40,40),q:point(44,40),r:point(40,44)};
  const floor=triangle(-1,5,5,130);
  const ink={...triangle(undefined,30,30,60),item:{},groundPlanes:[0,0,1,0],groundIndex:0};
  const far={...ink,startingFace:0,p:{x:30,y:130},q:{x:130,y:30},r:{x:130,y:130},
    item:local,surfaceBands:[{pitch:2},{pitch:1}],masks:[{}]};
  const paint=q=>orderStartingFaces(q,1280,720,eye,lens);
  // At (+210,+140) the wall's shadow box reaches the number, while
  // the projected sliver misses the strokes. Its infinite plane crosses
  // the sightline, so only a full raster gap can admit this move.
  const sliver={...ink,groundPlanes:[0,0,1,-1.5],p:{x:30,y:120},q:{x:120,y:30},r:{x:120,y:31}};
  assert.deepEqual(paint([digit,sliver,floor]),[sliver,floor,digit]);
  const ready=[digit,ink,far,floor];
  assert.deepEqual(paint(ready),[ink,far,floor,digit]);
  assert.deepEqual(ready,[digit,ink,far,floor]);
  const remote=triangle(-1,800,600),racer=portrait(43,41);
  const behind=[...ready,racer,remote];
  assert.deepEqual(paint(behind),[ink,far,floor,digit,racer,remote]);
  const noContact=[digit,ink,remote];
  assert.equal(paint(noContact),noContact);
  const keep=(f=ink,d=digit)=>{const q=[d,f,floor];assert.equal(paint(q),q);};
  // The separating plane can lie between the number and either viewpoint,
  // touch a stroke or cross just one vertex. None permits reordering.
  for(const z of [1,1.5,3])keep({...ink,groundPlanes:[0,0,1,-z]});
  for(const z of [0,-1])keep(ink,{...digit,r:point(40,44,z)});
  keep({...ink,groundPlanes:undefined});
  keep({...ink,item:local});
  keep({...ink,startingFace:-2});
  keep({...far,p:{x:30,y:67},q:{x:67,y:30}});
  keep(ink,{...digit,masks:[{}]});
  keep(ink,{...digit,p:{...digit.p,inside:false}});
  keep(ink,{...digit,item:{}});
  keep(portrait(42,42));
});
