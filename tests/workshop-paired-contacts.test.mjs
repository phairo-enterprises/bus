import test from 'node:test';
import assert from 'node:assert/strict';
import {createPieceLibrary,createWorkshop} from '../plate/plate-workshop.js';
import {physicalWorkshopPart} from '../plate/community-workshop-geometry.js';
import {selectionBounds} from '../plate/workshop-selection.js';

const library=createPieceLibrary([],null);
const base={vertices:[[-6,2,4],[10,2,4],[-6,8,16]],faces:[[0,1,2]]};
const detail={vertices:[...base.vertices,[2,2,4]],faces:[[0,3,2],[3,1,2]]};
const local={asset:'shape/mesh',mesh:base,detail,lodMetres:7,color:0xabc123,x:-12,y:-5,z:20,turn:3};
const piece={id:'sample',name:'Panel',parts:[local]};
function fixture(){
  let raw=null,serial=0;
  const storage={getItem:()=>raw,setItem:(_,value)=>{raw=value;}};
  const open=()=>createWorkshop({storage,library,makeId:kind=>kind+'-'+(++serial)});
  const editor=open();editor.newPlate('Geometry','local');return {editor,open};
}
function turn([x,y,z],q){
  return [[x,y,z],[z,y,-x],[-x,y,-z],[-z,y,x]][q];
}
const shift=(v,[x,y,z])=>[v[0]+x,v[1]+y,v[2]+z];
const place=(v,p)=>shift(turn(v,p.turn),[p.x,p.y,p.z]);

test('paired transforms preserve a nested placement, detail and winding through world-space triangle contact and Undo',()=>{
  for(let mask=0;mask<8;mask++)for(let rotation=0;rotation<4;rotation++)for(let q=0;q<4;q++){
    const {editor,open}=fixture(),at={x:140,y:71,z:-120,turn:q};
    const id=editor.place(piece,at),[copy]=editor.duplicate([id],[20,50,15]);
    const before=editor.document,depth=editor.undoDepth,sibling=editor.projected()[1];
    const scale=[2,3,1].map((n,i)=>mask&(1<<i)?-n:n),offset=[13,-17,27];
    const scaled=v=>shift(turn(v.map((n,k)=>n*scale[k]/2),rotation),offset);
    const reflected=[1,2,4,7].includes(mask);
    const face=([a,b,c])=>reflected?[a,c,b]:[a,b,c];
    editor.transformMesh([id],{scale,divisor:2,turn:rotation,offset});
    const saved=open(),[part,other]=saved.projected();
    assert.deepEqual(saved.document.placements.map(p=>p.id),[id,copy]);
    assert.deepEqual(other,sibling);assert.equal(part.lodMetres,7);assert.equal(part.color,local.color);
    assert.notEqual(saved.document.placements[0].item,saved.document.placements[1].item);
    assert.deepEqual(part.mesh,{vertices:base.vertices.map(scaled),faces:base.faces.map(face)});
    assert.deepEqual(part.detail,{vertices:detail.vertices.map(scaled),faces:detail.faces.map(face)});
    const world=base.vertices.map(v=>place(place(scaled(v),local),at));
    const bounds=selectionBounds(saved.document,[id]);
    for(let k=0;k<3;k++){
      assert.equal(bounds.min[k],Math.min(...world.map(v=>v[k])));
      assert.equal(bounds.max[k],Math.max(...world.map(v=>v[k])));
    }
    const contacts=physicalWorkshopPart(part,430);
    assert.equal(contacts.roundSolids.length,1);
    assert.deepEqual(contacts.roundSolids[0].vertices,face([0,1,2]).map(i=>{
      const [x,y,z]=world[i];return [x,430-y,z];
    }));
    assert.equal(saved.undoDepth,depth+1);saved.undo();assert.deepEqual(saved.document,before);
  }
});

test('invalid detail scaling or a lost transformed write preserves the exact paired definition and its Redo',()=>{
  let raw=null,write=true,serial=0;
  const storage={getItem:()=>raw,setItem:(_,text)=>{if(write)raw=text;}};
  const w=createWorkshop({library,storage,makeId:k=>k+'-'+(++serial)});
  const panel=structuredClone(piece);panel.parts[0].detail.vertices[3][0]=1;
  const id=w.place(panel,{x:5,y:2,z:11,turn:3});
  w.rename('Next');w.undo();
  const before=w.document,saved=raw;
  assert.throws(()=>w.transformMesh([id],{divisor:2}),/whole numbers/);
  write=false;assert.throws(()=>w.transformMesh([id],{turn:3}),/confirmed/);
  assert.equal(raw,saved);assert.equal(w.document,before);assert.equal(w.redoDepth,1);
});
