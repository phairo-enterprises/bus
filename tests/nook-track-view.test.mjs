import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {addNookTrackDetails} from '../plate/nook-track-view.js';
import {plateFloorAt} from '../plate/tectonic-plates.js';
import {arcadeColors,arcadeFinish,courtyardFinish,mixSwatches} from '../plate/arcade-palette.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
function ramp(x,detail='ramp',style='prism'){
  return {id:'test-'+x,region:'nook-track',floor:140,minX:x-14,maxX:x+74,minZ:-16,maxZ:130,
    gradeX:20,gradeZ:28,thickness:5,color:0x566176,corners:[[x-14,8],[x+42,130],[x+74,104],[x+14,-16]],
    nookTrack:{from:[x,140,-4],to:[x+58,188,117],width:34,style,detail,ink:0xe8a64c,next:[]}};
}

test('nook track decks follow the collision plane across the entire mitered join and retain the open corners',()=>{
  const p=ramp(13),stage=new T.Group();
  addNookTrackDetails(T,stage,r=>r,[p]);
  stage.updateMatrixWorld(true);
  const down=new T.Vector3(0,-1,0);
  for(const [x,z] of [[11,5],[44,60],[68,109]]){
    const ray=new T.Raycaster(new T.Vector3(x,0,z),down);
    const hit=ray.intersectObjects(stage.children)[0];
    assert.ok(hit);
    assert.ok(Math.abs(hit.point.y+plateFloorAt(p,x,z))<.001);
  }
  const outside=new T.Raycaster(new T.Vector3(66,0,-8),down);
  assert.equal(outside.intersectObjects(stage.children).length,0);
});

test('the ramp cap uses the entrance lamp hue and preserves the serialized track and custom paint',()=>{
  for(const ink of [arcadeColors.purple,arcadeColors.orange,arcadeColors.blue]){
    const source=arcadeFinish(ink);
    for(const color of [source.enamel,0x5a95a1]){
      const p=ramp(13),stage=new T.Group();p.color=color;p.nookTrack.ink=ink;
      const saved=structuredClone(p);
      addNookTrackDetails(T,stage,r=>r,[p]);
      stage.updateMatrixWorld(true);
      const ray=new T.Raycaster(new T.Vector3(44,0,60),new T.Vector3(0,-1,0));
      const [hit]=ray.intersectObjects(stage.children);
      const paint=new T.Color().fromBufferAttribute(hit.object.geometry.attributes.color,hit.face.a);
      const expected=color===source.enamel?courtyardFinish(ink).enamel:mixSwatches(color,source.shine,.22);
      assert.equal(paint.getHex(),expected);assert.deepEqual(p,saved);
    }
  }
});

test('six aperture silhouettes share one finish material and geographically bounded meshes',()=>{
  const styles=['prism','foundry','signal','garden','switchback','ribbon'];
  const profiles=new Set();
  for(const [i,style] of styles.entries()){
    const group=new T.Group(),resources=[];
    addNookTrackDetails(T,group,r=>(resources.push(r),r),[ramp(i*100,'mouth',style),ramp(10000,'tunnel',style)]);
    assert.equal(new Set(group.children.map(m=>m.material)).size,1);
    assert.ok(resources.every(r=>r.isBufferGeometry || r.isMaterial));
    const vertices=[];
    for(const m of group.children){
      assert.ok(m.frustumCulled && m.geometry.boundingSphere.radius<300);
      const g=m.geometry,pos=g.attributes.position;
      assert.equal(pos.count,g.attributes.color.count);
      assert.equal(pos.count,g.attributes.normal.count);
      for(let n=0;n<pos.count;n++) {
        const v=new T.Vector3().fromBufferAttribute(pos,n).add(m.position);
        if(v.x<9000)vertices.push([Math.round(v.x-i*100),Math.round(v.y),Math.round(v.z)].join(','));
      }
    }
    profiles.add([...new Set(vertices)].sort().join('/'));
  }
  assert.equal(profiles.size,styles.length);
});

test('streamed stages with the same tracks reuse tessellated bytes while owning separate GPU resources',()=>{
  const p=ramp(30,'tunnel'),a=new T.Group(),b=new T.Group();
  addNookTrackDetails(T,a,r=>r,[p]);
  addNookTrackDetails(T,b,r=>r,[{region:'other'},p]);
  assert.equal(a.children.length,b.children.length);
  for(let i=0;i<a.children.length;i++){
    const ga=a.children[i].geometry,gb=b.children[i].geometry;
    assert.notEqual(ga,gb);assert.notEqual(ga.attributes.position,gb.attributes.position);
    assert.equal(ga.attributes.position.array,gb.attributes.position.array);
    assert.equal(ga.index.array,gb.index.array);
  }
});

test('a switch at a tunnel mouth keeps the entrance and marks the alternate side on the floor',()=>{
  const makeStage=branchSide=>{
    const p=ramp(0,'mouth');
    p.nookTrack.next=branchSide?['straight','alternate']:['straight'];
    p.nookTrack.branchSide=branchSide;
    const group=new T.Group();
    addNookTrackDetails(T,group,r=>r,[p]);
    let count=0;
    const alternate=[];
    for(const mesh of group.children){
      const {position,color}=mesh.geometry.attributes;
      count+=position.count;
      for(let i=0;i<position.count;i++){
        const swatch=new T.Color().fromBufferAttribute(color,i).getHex();
        if(swatch===arcadeFinish(p.nookTrack.ink).lamp){
          alternate.push(new T.Vector3().fromBufferAttribute(position,i).add(mesh.position));
        }
      }
    }
    return {count,alternate};
  };
  const plain=makeStage(0),left=makeStage(-1),right=makeStage(1);
  assert.equal(plain.alternate.length,0);
  assert.equal(left.count-plain.count,16);
  assert.equal(right.count,left.count);
  assert.equal(left.alternate.length,8);
  assert.equal(right.alternate.length,8);
  assert.ok(left.alternate.every((p,i)=>p.x<right.alternate[i].x));
});

test('a long kinked deck preserves its two simulation planes across rendering cells',()=>{
  const stage=new T.Group(),p=ramp(0);
  Object.assign(p,{minX:-100,maxX:2250,minZ:-120,maxZ:80,
    corners:[[-100,-80],[2110,-120],[2250,60],[80,80]]});
  p.nookTrack.from=[-10,100,0];p.nookTrack.to=[2180,470,-30];p.nookTrack.width=160;
  addNookTrackDetails(T,stage,r=>r,[p]);stage.updateMatrixWorld(true);
  for(const x of [250,900,1100,1400,1875])for(const z of [-42,29]){
    const ray=new T.Raycaster(new T.Vector3(x,0,z),new T.Vector3(0,-1,0));
    const hit=ray.intersectObjects(stage.children)[0];
    assert.ok(hit && Math.abs(hit.point.y+plateFloorAt(p,x,z))<.001,`${x},${z}`);
  }
});
