import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {arcadeColors,enclosureOpacity,tesseractLook} from '../plate/arcade-palette.js';
import {mountStartingBlocks} from '../plate/starting-blocks.js';
import {registerSurvey,mountRegisteredSurvey} from '../plate/survey-stage.js';
import {locusNumberGeometry} from '../plate/locus-number-geometry.js';
const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const world=([x,y,z])=>new T.Vector3(x,-y,z);
const steep={number:100,x:-414,y:154.908203125,z:-5005,support:'s9-plank-01-001',
  normal:[.03371519,-.63862702,-.76877748],surface:[-414,175.01371137,-5005],
  forward:[.99431245,-.05632073,.09039204],width:40,depth:40};
function places(){
  return Array.from({length:100},(_,i)=>i===99?steep:{
    number:i+1,surface:[(i%2)*48,0,Math.floor(i/2)*52],forward:[0,0,-1],
    normal:[0,-1,0],width:36,depth:40
  });
}
test('numbered rims and Locus faces follow every measured plane including the steep last plank',()=>{
  const seats=places(),copy=structuredClone(seats),resources=[],stage=new T.Group();
  const mesh=mountStartingBlocks(T,stage,o=>{resources.push(o);return o;},seats);
  assert.deepEqual(seats,copy);
  assert.equal(stage.children.length,1);
  assert.equal(mesh.userData.staticGround,true);
  assert.equal(resources.length,2);
  const {geometry:g,material:m}=mesh;
  assert.ok(m.depthTest && !m.map && m.vertexColors);
  assert.equal(m.transparent,tesseractLook);
  assert.equal(m.depthWrite,!tesseractLook);
  assert.equal(m.opacity,tesseractLook?enclosureOpacity:1);
  assert.equal(m.side,T.FrontSide);
  assert.ok(!g.getAttribute('uv'));
  const xyz=g.getAttribute('position');
  assert.equal(xyz.count,g.getAttribute('color').count);
  assert.equal(xyz.count,g.getAttribute('normal').count);
  const epsilon=.0006;
  const sample=i=>new T.Vector3().fromBufferAttribute(xyz,i);
  let offset=0,index=0;
  for(const seat of seats){
    const center=world(seat.surface),up=world(seat.normal).normalize();
    const right=world(seat.forward).cross(up).normalize(),forward=up.clone().cross(right);
    const glyph=locusNumberGeometry(seat.number),count=16+glyph.positions.length/2;
    const triangles=16+glyph.indices.length/3;
    let cellSize;
    const local=i=>{
      const v=sample(offset+i).sub(center);
      return [v.dot(right),v.dot(forward),v.dot(up)];
    };
    for(let i=0;i<count;i++){
      const [x,y,z]=local(i);
      assert.ok(Math.abs(x)<=seat.width/2+epsilon && Math.abs(y)<=seat.depth/2+epsilon);
      if(i<16){
        const outer=i<4;
        if(outer){
          assert.ok(Math.abs(Math.abs(x)-seat.width/2)<epsilon);
          assert.ok(Math.abs(Math.abs(y)-seat.depth/2)<epsilon);
        }
        if(outer || i>=12)assert.ok(Math.abs(z)<epsilon);
        else assert.ok(z>0 && Math.abs(z-local(16)[2])<epsilon,'the ridge must stay level with the ink');
      }else{
        assert.ok(z>0 && z<1.5 && Math.abs(z-local(16)[2])<epsilon);
        const color=new T.Color().fromBufferAttribute(g.getAttribute('color'),offset+i);
        assert.equal(color.getHex(),arcadeColors.cave);
        const j=(i-16)*2,py=glyph.positions[j+1]-.5;
        const px=glyph.positions[j]-(glyph.advance-1/7)/2;
        cellSize??=y/py;
        assert.ok(cellSize>0);
        assert.ok(Math.abs(x-cellSize*px)<.002 && Math.abs(y-cellSize*py)<.002);
        assert.ok(Math.abs(x)<seat.width/2-3 && Math.abs(y)<seat.depth/2-3);
      }
    }
    for(let i=0;i<triangles;i++){
      const face=Array.from(g.index.array.slice(index,index+3));
      assert.ok(face.every(j=>j>=offset && j<offset+count));
      const [a,b,c]=face.map(sample);
      assert.ok(b.sub(a).cross(c.sub(a)).dot(up)>0,'face turned below the supporting ground');
      index+=3;
    }
    offset+=count;
  }
  assert.equal(offset,xyz.count);
  assert.equal(index,g.index.count);
  assert.equal(index/3,4048);
  for(const item of resources)item.dispose();
});

test('only a registered survey mounts starting places and the seat center stays open',()=>{
  const stage=new T.Group(),resources=[],own=o=>{resources.push(o);return o;},plates=[];
  const seats=places(),map={space:{plates},lineup:{seats}};
  assert.equal(mountRegisteredSurvey(T,stage,own,map),false);
  registerSurvey(plates,()=>{});
  assert.ok(mountRegisteredSurvey(T,stage,own,{space:{plates}}));
  assert.ok(mountRegisteredSurvey(T,stage,own,{space:{plates},lineup:{seats:[]}}));
  assert.equal(stage.children.length,0);
  assert.ok(mountRegisteredSurvey(T,stage,own,map));
  const mesh=stage.children[0];
  const [x,y,z]=seats[0].surface;
  const down=(u,v)=>new T.Raycaster(new T.Vector3(x+u,-y+3,z+v),new T.Vector3(0,-1,0)).intersectObject(mesh);
  assert.equal(down(-11,0).length,0,'no false surface over the existing ground');
  assert.ok(down(17,0).length>0);
  assert.ok(down(0,0).length>0);
  assert.equal(down(19,0).length,0);
  for(const item of resources)item.dispose();
});
