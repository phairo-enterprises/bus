import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {cabinetHologram} from '../plate/cabinet-hologram.js';
import {ZERO_MAPS} from '../plate/zero-maps.js';
import {buildTeleportPads} from '../plate/zero-pad-mesh.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const own=resource=>resource;

// Compare the indexed triangle stream in world coordinates, including its
// order, material and orientation. Packing local offsets rounds to float32.
function triangles(pad){
  const result=[],point=new T.Vector3();
  pad.updateWorldMatrix(true,true);
  for(const mesh of pad.children){
    const {position,normal,uv}=mesh.geometry.attributes;
    for(const i of mesh.geometry.index.array){
      point.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);
      result.push([point.x,point.y,point.z].map(n=>Math.round(n*1e5)).concat(
        normal.getX(i),normal.getY(i),normal.getZ(i),uv.getX(i),uv.getY(i),mesh.material.color.getHex()));
    }
  }
  return result;
}

function survey(pad,limit){
  const rows=[];
  for(const part of cabinetHologram(pad,1,limit,T).parts){
    for(const index of part.indices){
      const {x,y,z}=part.vertices[index];
      rows.push([x,y,z].map(n=>Math.round(n*1e5)).concat(part.base));
    }
  }
  return rows;
}

test('opaque pip batches retain all five telepad patterns in the world and the small-object survey',()=>{
  const map=ZERO_MAPS[0],original=new T.Group(),packed=new T.Group();
  buildTeleportPads(T,original,own,map);
  buildTeleportPads(T,packed,own,map,{batchPips:true});
  assert.equal(original.children.length,10);
  assert.equal(packed.children.length,10);
  assert.equal(original.children.reduce((sum,pad)=>sum+1+pad.children.length,0),40);
  assert.equal(packed.children.reduce((sum,pad)=>sum+1+pad.children.length,0),22);
  for(const [i,pad] of packed.children.entries()){
    const source=original.children[i];
    assert.deepEqual(pad.position,source.position);
    assert.equal(pad.material.color.getHex(),source.material.color.getHex());
    assert.deepEqual(triangles(pad),triangles(source));
    assert.deepEqual(survey(pad,48),survey(source,48));
    if(i>=5)assert.equal(pad.children[0].geometry,packed.children[i-5].children[0].geometry);
  }
});
