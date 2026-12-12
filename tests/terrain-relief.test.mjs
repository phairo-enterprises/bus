import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {buildCourt,court,courtPlate} from '../plate/arcade-court.js';
import {addDepthCourse,finishCoursePlatform} from '../plate/course-slope.js';
import {buildCourseTerrain} from '../plate/course-terrain.js';
import {PLATE_MAPS} from '../plate/plate-maps.js';
import {createEnvironmentProxies} from '../plate/environment-proxy.js';
import {buildWorldLandmarks,buildPaving,worldSpace} from '../plate/world-landmarks.js';
import {districtSigns} from '../plate/starting-district.js';
import {addNookTrackDetails} from '../plate/nook-track-view.js';
import {crownPanels} from '../plate/nook-crowns.js';
import {courtyardFinish} from '../plate/arcade-palette.js';
import {plateFloorAt} from '../plate/tectonic-plates.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const keep=x=>x,triangles=g=>g.index.count/3;

test('north gallery rests on the two banks and arch, with a clear center and no new ground obstruction',()=>{
  const stage=new T.Group();
  buildCourt(T,stage,keep,new T.BoxGeometry());
  stage.updateMatrixWorld(true);
  const canopy=stage.getObjectByName('North gallery canopy'),glass=stage.getObjectByName('North gallery glass');
  for(const part of [canopy,glass]){
    assert.ok(part && !part.material.map && !part.geometry.attributes.uv);
    assert.ok(new T.Box3().setFromObject(part).min.y>=-court.floor+80);
  }
  assert.ok(canopy.material.depthWrite && !canopy.material.transparent);
  assert.ok(glass.material.transparent && !glass.material.depthWrite);
  assert.ok(triangles(canopy.geometry)+triangles(glass.geometry)<=256);
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,0,-1));
  for(const x of [144,674]){
    const hit=y=>{
      ray.ray.origin.set(x,y-court.floor,0);
      return ray.intersectObjects([canopy,glass]).map(h=>h.object);
    };
    assert.deepEqual(hit(64),[]);
    assert.deepEqual(hit(130),[glass]);
    assert.equal(hit(157)[0],canopy);
  }
  const ring=stage.children.find(m=>m.geometry.type==='TorusGeometry');
  assert.equal(ring.position.y-ring.scale.y,-court.floor+138);
  ray.ray.origin.set(390,ring.position.y,0);
  assert.equal(ray.intersectObjects([canopy,glass,ring]).length,0);
});

test('direction chevrons and folded lane markers meet steep and level paving without floating',()=>{
  const stage=new T.Group(),ids=['north-climb','east-climb','basin-west-bend'];
  const plates=worldSpace.plates.filter(p=>ids.includes(p.id));
  assert.equal(plates.length,ids.length);
  buildPaving(T,stage,keep,{plates});
  stage.updateMatrixWorld(true);
  for(const plate of plates){
    const parts=stage.children.filter(o=>o.terrainMarking && o.userData.plateId===plate.id);
    assert.ok(parts.length>0);
    const heights=new Set();
    for(const part of parts){
      const g=part.geometry,pos=g.attributes.position;
      assert.ok(!part.material.map && !g.attributes.uv && g.index);
      for(let i=0;i<pos.count;i++){
        const p=new T.Vector3().fromBufferAttribute(pos,i).applyMatrix4(part.matrixWorld);
        const rise=plateFloorAt(plate,p.x,p.z)+p.y;
        const height=Math.round(2*rise)/2;
        assert.ok(Math.abs(height-rise)<.0001);
        heights.add(height);
      }
    }
    assert.deepEqual(heights,new Set(plate.id==='basin-west-bend'?[0,1.5,3]:[0,1.5]));
  }
});

test('court fixtures and the original workshop rail keep pick depth through detail changes',()=>{
  const stage=new T.Group();
  buildCourt(T,stage,keep,new T.BoxGeometry(),{workshopCatalog:true});
  stage.updateMatrixWorld(true);
  const rail=stage.children[0];
  const eye=new T.PerspectiveCamera(60,1,.1,40000);
  const lod=createEnvironmentProxies(T);
  lod.index(stage,new Set(stage.children),'backup-strats');
  try{
    const original=rail.geometry;
    assert.equal(triangles(original),12);
    assert.ok(!rail.material.map && !original.attributes.uv);
    const ray=new T.Raycaster(rail.position.clone().add(new T.Vector3(0,70,0)),new T.Vector3(0,-1,0));
    const distance=ray.intersectObject(rail)[0].distance;
    function select(depth,range){
      eye.position.copy(rail.position);eye.position.z+=depth;
      eye.lookAt(rail.position);eye.updateMatrixWorld(true);
      return lod.select(rail,range,28,eye,512);
    }
    assert.equal(select(60,100),false,'close optical inspection keeps the full relief');
    assert.equal(select(16000,100),true);
    assert.equal(triangles(rail.geometry),2);
    assert.equal(ray.intersectObject(rail)[0].distance,distance);
    assert.equal(select(16000,1),false);
    assert.equal(rail.geometry,original);
    for(const x of [302,478]){
      const foot=stage.children.find(mesh=>mesh.position.x===x && mesh.position.y===23-court.floor);
      const bounds=new T.Box3().setFromObject(foot);
      assert.deepEqual(bounds.getSize(new T.Vector3()).toArray(),[66,46,18]);
      assert.ok(new Set(foot.geometry.attributes.position.array.filter((_,i)=>i%3===1)).size>4);
    }
  }finally{lod.dispose();}
});

test('live court groups the raised dividers and retains genuine side faces on every district arrow',t=>{
  const stage=new T.Group();
  buildCourt(T,stage,keep,new T.BoxGeometry());
  const marks=stage.children.filter(o=>o.userData.staticGround);
  assert.deepEqual(marks.map(o=>o.userData.plateId),[courtPlate.id,'west-cabinet-gallery']);
  const [ticks]=marks;
  stage.updateMatrixWorld(true);
  function checkAccent(mesh){
    const m=mesh.material;
    assert.ok(m.transparent && m.opacity>0 && m.opacity<1 && m.depthTest && !m.depthWrite);
    assert.ok(!m.map && !mesh.geometry.attributes.uv);
  }
  for(const mesh of marks)checkAccent(mesh);
  const ray=new T.Raycaster(new T.Vector3(383,-court.floor+10,120),new T.Vector3(0,-1,0));
  assert.equal(ray.intersectObject(ticks)[0].point.y,-court.floor+1.5);
  ray.ray.origin.set(383,-court.floor+1,115);
  ray.ray.direction.set(0,0,1);
  assert.equal(ray.intersectObject(ticks)[0].point.z,119);
  const ctx={fillRect(){},fillText(){},measureText:()=>({width:40})};
  const original=globalThis.document;globalThis.document={createElement:()=>({getContext:()=>ctx})};
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document;});
  const signs=new T.Group();
  buildWorldLandmarks(T,signs,keep,{places:[],space:{plates:[worldSpace.plates.find(p=>p.id==='newsroom-floor')]}});
  const arrows=signs.children.filter(o=>o.userData.staticGround && !o.terrainMarking && !o.userData.surveySurface);
  assert.equal(arrows.length,districtSigns.filter(s=>s.toward).length);
  for(const arrow of arrows){
    const sign=districtSigns.find(s=>s.x===arrow.position.x && s.z===arrow.position.z && s.toward);
    assert.equal(arrow.rotation.y,Math.atan2(sign.toward.x-sign.x,sign.toward.z-sign.z));
    assert.equal(new T.Box3().setFromObject(arrow).getSize(new T.Vector3()).y,3);
    checkAccent(arrow);
    const normal=arrow.geometry.attributes.normal;
    assert.ok(Array.from({length:normal.count},(_,i)=>normal.getY(i)).includes(0));
  }
});

test('the entry ramp keeps both support brackets without drawing shoulders across the court',()=>{
  const {nookTrack:track}=worldSpace.plates.find(p=>p.nookTrack?.crown?.id===courtPlate.id);
  const brackets=[];
  crownPanels(track,courtyardFinish(track.ink),(a,b,c,d)=>brackets.push([a,b,c,d]));
  assert.equal(brackets.length,6);
  for(const [,y] of brackets.flat())assert.ok(y < -court.floor);
});

test('tower glazing and quarry faces are recessed without changing the walkable roof or footprint',()=>{
  const tower={id:'east-tower-shaft',region:'east-roof-ward',minX:0,maxX:290,minZ:0,maxZ:232,
    floor:0,thickness:290,color:0x537386};
  for(const plate of [tower,{...tower,region:'quarry-headland',id:'headland-nose'}]){
    const stage=new T.Group();buildPaving(T,stage,keep,{plates:[plate]});stage.updateMatrixWorld(true);
    const ray=new T.Raycaster(new T.Vector3(-20,-100,116),new T.Vector3(1,0,0));
    const [side]=ray.intersectObjects(stage.children);
    assert.ok(side.point.x>1 && side.point.x<29);
    assert.equal(Boolean(side.object.glassLod),plate===tower);
    const top=new T.Raycaster(new T.Vector3(.05,20,116),new T.Vector3(0,-1,0));
    assert.equal(top.intersectObjects(stage.children)[0].point.y,0);
    const body=stage.children.find(mesh=>mesh.userData.surveySurface);
    assert.deepEqual(new T.Box3().setFromObject(body).getSize(new T.Vector3()).toArray(),[290,290,232]);
  }
});

test('distant track ribs reuse the complete running surface and the same GPU vertex attributes',t=>{
  const stage=new T.Group();
  addNookTrackDetails(T,stage,keep,worldSpace.plates);
  let detailed=0,reduced=0,cells=0;
  for(const mesh of stage.children){
    const {geometry,reliefLod}=mesh;
    detailed+=triangles(geometry);
    reduced+=triangles(reliefLod?.geometry??geometry);
    if(!reliefLod)continue;
    cells++;
    assert.ok(reliefLod.error>0);
    const coarse=reliefLod.geometry;
    assert.equal(coarse.index.array.buffer,geometry.index.array.buffer);
    assert.ok(coarse.index.count<geometry.index.count);
    assert.equal(coarse.index.array.byteOffset,geometry.index.array.byteOffset);
    for(const key of ['position','normal','color'])assert.equal(coarse.attributes[key],geometry.attributes[key]);
  }
  assert.ok(cells>0 && reduced<detailed);
  t.diagnostic(cells+' track cells with two profiles · '+detailed+' detailed triangles · '+reduced+' reduced');
});

test('all depth-course caps cover the authored grade exactly once at both LODs',t=>{
  let count=0,near=0,far=0;
  for(const {depthCourse:course} of PLATE_MAPS){
    if(!course)continue;
    const stage=new T.Group(),authored=structuredClone(course);
    addDepthCourse(T,stage,keep,course);
    assert.deepEqual(course,authored);
    assert.equal(stage.children.length,course.plates.length);
    for(const [i,mesh] of stage.children.entries()){
      const p=course.plates[i],w=p.maxX-p.minX,d=p.maxZ-p.minZ;
      assert.equal(mesh.userData.plateId,p.id);
      assert.ok(!mesh.material.map && !mesh.geometry.attributes.uv);
      assert.deepEqual(mesh.position.toArray(),[p.minX,-p.floor,p.minZ]);
      assert.ok(triangles(mesh.geometry)>triangles(mesh.reliefLod.geometry));
      count++;near+=triangles(mesh.geometry);far+=triangles(mesh.reliefLod.geometry);
      for(const g of [mesh.geometry,mesh.reliefLod.geometry]){
        const pos=g.attributes.position,idx=g.index.array;
        const onGrade=v=>Math.abs(v.y+p.gradeX*v.x/w)<.0001;
        let area=0,peak=0;
        const vertices=Array.from({length:pos.count},(_,n)=>new T.Vector3().fromBufferAttribute(pos,n));
        for(const v of vertices){
          assert.ok(v.x>=0 && v.x<=w && v.z>=0 && v.z<=d,p.id);
          peak=Math.max(peak,v.y+p.gradeX*v.x/w);
        }
        for(let n=0;n<idx.length;n+=3){
          const a=vertices[idx[n]],b=vertices[idx[n+1]],c=vertices[idx[n+2]];
          const normal=b.clone().sub(a).cross(c.clone().sub(a));
          assert.ok(normal.lengthSq()>1e-9,p.id);
          if(onGrade(a)&&onGrade(b)&&onGrade(c)){
            assert.ok(normal.y>0,p.id);area+=normal.y/2;
          }
        }
        assert.ok(Math.abs(area-w*d)<.001,p.id);
        if(g===mesh.geometry && (p.id==='fern-bank' || p.id==='garden-west-bed' || p.id==='meadow-landing-green'))
          assert.ok(peak>3,p.id+' has raised foliage');
        else if(g!==mesh.geometry || course.style==='streets')assert.ok(peak<.0001,p.id);
      }
    }
  }
  assert.ok(count>250 && far<near/2);
  t.diagnostic(count+' terraces · '+near+' detailed triangles · '+far+' reduced');
});

test('cabinet ledges share profiles, keep open internal seams, and retain their exact landing extents',t=>{
  const profiles=new Map(),paint=new T.MeshBasicMaterial({color:0x557788});
  for(let ends=0;ends<=3;ends++){
    const tile=new T.Mesh(new T.BoxGeometry(),paint);
    tile.geometry.clearGroups();
    finishCoursePlatform(T,tile,keep,profiles,ends);
    const n=tile.geometry.attributes.normal;
    const sides=Array.from({length:n.count},(_,i)=>n.getX(i));
    assert.equal(sides.some(x=>x<-.99),Boolean(ends&1));
    assert.equal(sides.some(x=>x>.99),Boolean(ends&2));
  }
  let platforms=0;
  for(const map of PLATE_MAPS){
    const stage=new T.Group(),box=new T.BoxGeometry(),tiles=[];
    function block(parent,x,y,z,w,h,d){
      const mesh=new T.Mesh(box,paint);
      mesh.position.set(x,y,z);mesh.scale.set(w,h,d);parent.add(mesh);
      if(h===12 && d===48)tiles.push(mesh);
      return mesh;
    }
    buildCourseTerrain(T,stage,keep,map,block,()=>paint);
    assert.equal(tiles.length,map.platforms.length);
    assert.equal(new Set(tiles.map(m=>m.geometry)).size,1);
    for(const [i,tile] of tiles.entries()){
      const [x,y,w]=map.platforms[i];
      const bounds=new T.Box3().setFromObject(tile);
      assert.deepEqual([bounds.min.x,bounds.max.x,bounds.max.y],[x,x+w,-y]);
      assert.equal(triangles(tile.reliefLod.geometry),12);
      platforms++;
    }
  }
  t.diagnostic(PLATE_MAPS.length+' maps · '+platforms+' landings');
});
