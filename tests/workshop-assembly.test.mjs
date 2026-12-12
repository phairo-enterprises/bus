import test from 'node:test';
import assert from 'node:assert/strict';
import {createPieceLibrary,createWorkshop} from '../plate/plate-workshop.js';
import {openWorkshopCommands} from '../plate/workshop-commands.js';

const zero={x:0,y:0,z:0,turn:0};
const triangle={vertices:[[0,0,0],[1,0,0],[0,5,1]],faces:[[0,1,2]]};
const library=createPieceLibrary([],null);
const entry=id=>library.entries.find(p=>p.id==='shape/'+id);
function fixture(){
  let raw=null,id=0,write=true;
  const storage={getItem:()=>raw,setItem:(k,value)=>{if(!write)throw Error('Full');raw=value;}};
  const open=()=>createWorkshop({library,storage,makeId:prefix=>prefix+'-'+(++id)});
  const workshop=open();
  const a=workshop.place(entry('box'),{...zero,x:10});
  const b=workshop.place(entry('ramp'),{x:12,y:8,z:5,turn:1});
  const c=workshop.placeMesh('Mesh',triangle,{...zero,z:-5},0xfabcd0);
  return {open,workshop,a,b,c,canWrite:v=>{write=v;}};
}
function controls(workshop){
  let page,field,changes=0;
  const ctx={show:p=>{page=p;field=null;},edit:(label,initial,submit)=>{field=submit;},
    currentVisit:()=>{const p=page,f=field;return ()=>page===p&&field===f;}};
  openWorkshopCommands(ctx,{workshop,changed:()=>changes++,actor:()=>zero,browser:{document:{createElement:()=>({})}}});
  return {press(id){const item=page.items.find(x=>x.id===id);assert.ok(item&&!item.disabled,id);return item.run();},
    submit:text=>field(text),get page(){return page;},get changes(){return changes;}};
}
const poses=w=>w.document.placements.map(({x,y,z,turn})=>[x,y,z,turn]);

test('duplicate rotates around chosen placement, isolates edits and round trips one history operation',()=>{
  const {workshop:w,open,a,b,c}=fixture(),before=w.document,depth=w.undoDepth;
  const created=w.duplicate([b,c,a],[3,4,5],1,b);
  assert.deepEqual(poses(w).slice(3),[[10,4,12,1],[15,12,10,2],[5,4,22,1]]);
  assert.deepEqual(w.document.placements.slice(0,3),before.placements);
  assert.equal(w.undoDepth,depth+1);assert.equal(new Set([a,b,c,...created]).size,6);
  const reopened=open();reopened.undo();assert.deepEqual(reopened.document,before);
  reopened.redo();assert.deepEqual(reopened.document,w.document);
  reopened.resize([created[0]],[9,8,7]);reopened.recolor([created[2]],0);
  assert.deepEqual(w.projected().slice(0,3),open().projected().slice(0,3));
  assert.equal(reopened.projected()[3].size[0],9);assert.equal(reopened.projected()[5].color,0);
});

test('bounded grid validates every planned copy before commit and recovers on failure',()=>{
  const {workshop:w,open,a,b,canWrite}=fixture(),before=w.document,depth=w.undoDepth;
  for(const args of [[999999,1,[1,2,3]],[2,2,[2**25,0,0]],[2,1,[0.5,4,0]],[1,1,[0,0,0]]])
    assert.throws(()=>w.array([a,b],...args,[0,0,5]));
  canWrite(false);assert.throws(()=>w.array([a],2,1,[2,3,4],[0,0,0]),/Full/);
  assert.equal(w.document,before);assert.equal(w.undoDepth,depth);assert.deepEqual(open().document,before);
  canWrite(true);
  const created=w.array([a,b],3,2,[50,10,0],[0,0,70]);
  assert.equal(created.length,10);assert.equal(new Set(created).size,10);
  assert.deepEqual(poses(w).slice(-2),[[110,20,70,0],[112,28,75,1]]);
  assert.equal(w.undoDepth,depth+1);w.undo();assert.deepEqual(w.document,before);
});

test('keyboard preserves the selected pivot across toggles and supports explicit points, duplication and stairs',()=>{
  const {workshop:w,a,b}=fixture(),ui=controls(w),{press,submit}=ui;
  press('select');press('instance-'+b);press('instance-'+a);press('edit');press('assembly');press('pivot-placement');
  press('pivot-'+b);press('selection');press('instance-'+b);press('instance-'+b);press('edit');
  press('assembly');press('rotate');
  assert.deepEqual(poses(w).slice(0,2),[[7,0,7,1],[12,8,5,2]]);
  press('undo');press('assembly');press('pivot-point');submit('0 0 0');
  press('assembly');press('rotate');
  assert.deepEqual(poses(w).slice(0,2),[[0,0,-10,1],[5,8,-12,2]]);
  press('assembly');press('duplicate');submit('0 10 0 0');
  press('assembly');press('array');submit('2 1 100 10 0 0 0 0');
  assert.deepEqual(poses(w).slice(-2),[[100,20,-10,1],[105,28,-12,2]]);
  assert.equal(ui.changes,5);
});

import {regionSelection,selectionBounds,selectionCost} from '../plate/workshop-selection.js';

test('actual ramp rise and turned extents, mesh vertices and a compound transform bound the selection',()=>{
  const {workshop:w,a,b,c}=fixture();
  assert.deepEqual(selectionBounds(w.document,[b]),{min:[12,-10,-169],max:[99,66,5]});
  assert.deepEqual(selectionBounds(w.document,[a,b,c]),{min:[0,-24,-169],max:[126,66,87]});
  assert.deepEqual(regionSelection(w.document,[12,-10,-169],[99,66,5],true),[b]);
  assert.deepEqual(regionSelection(w.document,[12,-10,-169],[99,66,5],false),[a,b]);
  const item=w.compile([a,b,c],'Pair and mesh');
  w.move([item],{...zero,turn:1});
  assert.deepEqual(selectionBounds(w.document,[item]),{min:[-169,-24,-116],max:[87,66,10]});
});

test('align and distribute preserve unselected components and coordinates, reporting half-unit snaps',()=>{
  const {workshop:w,a,b,c}=fixture(),before=w.document;
  assert.equal(w.arrange([a,b],'z','min'),0);
  assert.deepEqual(poses(w),[[10,0,-169,0],[12,8,5,1],[0,0,-5,0]]);
  w.undo();assert.deepEqual(w.document,before);
  assert.equal(w.arrange([a,b],'x','center'),1);
  assert.deepEqual(poses(w),[[10,0,0,0],[25,8,5,1],[0,0,-5,0]]);
  w.undo();assert.equal(w.arrange([a,b,c],'x','distribute'),1);
  assert.deepEqual(poses(w),[[10,0,0,0],[-9,8,5,1],[0,0,-5,0]]);
  w.undo();w.arrange([a,b,c],'y','max');
  assert.deepEqual(poses(w),[[10,66,0,0],[12,8,5,1],[0,61,-5,0]]);
});

test('keyboard combines region, shared-source selection and toggles, inspects cost, substitutes selected geometry and undoes',()=>{
  const {workshop:w,a,b,c}=fixture();
  const [copy]=w.duplicate([a],[300,5,1]);
  const before=w.document,oldPoses=poses(w);
  const ui=controls(w),{press,submit}=ui;
  press('select');press('contain');submit('10 -24 0 126 0 87');press('shared');
  press('instance-'+c);press('instance-'+c);press('edit');press('assembly');press('cost');
  assert.match(ui.page.description,/2 placements · 16 vertices/);
  assert.match(ui.page.description,/1 unique definitions · 8 vertices/);
  press('done');press('replace');const mesh=w.document.placements[2].item;press('replace-'+mesh);
  assert.deepEqual(poses(w),oldPoses);
  assert.deepEqual(w.document.placements.map(p=>p.item),[mesh,before.placements[1].item,mesh,mesh]);
  assert.deepEqual(w.document.placements.map(p=>p.id),[a,b,c,copy]);
  press('undo');assert.deepEqual(w.document,before);
  press('assembly');press('align');press('axis-z');press('min');
  assert.equal(w.document.placements.at(-1).z,0);
});

test('detail and physical counts distinguish unique selected definitions from instances',()=>{
  const {workshop:w,c}=fixture();
  w.attachDetail([c],triangle);
  const [copy]=w.duplicate([c],[50,0,1]);
  assert.deepEqual(selectionCost(w.document,[c,copy]),{count:2,definitions:1,
    instances:{vertices:6,polygons:2,detailVertices:6,detailFaces:2},stored:{vertices:3,polygons:1,detailVertices:3,detailFaces:1}});
});

test('keyboard extracts reusable anchored geometry without touching source placements or erasing provenance',()=>{
  const {workshop:w,a,b,open,canWrite}=fixture(),before=w.document;
  canWrite(false);assert.throws(()=>w.extract([a,b],'Path',[10,2,3]),/Full/);
  assert.equal(w.document,before);canWrite(true);
  const {press,submit}=controls(w);
  press('select');press('instance-'+a);press('instance-'+b);press('edit');press('assembly');
  press('extract');submit('Path');submit('10 2 3');
  const item=w.document.items.at(-1);
  assert.deepEqual(w.document.placements,before.placements);
  assert.deepEqual(item.parts.map(p=>[p.x,p.y,p.z,p.turn]),[[0,-2,-3,0],[2,6,2,1]]);
  press('rename');submit('Bridge');
  const info=open().inspectItem(item.id);
  assert.equal(info.item.name,'Bridge');assert.deepEqual(info.source.refs.map(x=>x.placement),[a,b]);
  press('place');press('pose');submit('110 2 3 0');press('place');
  assert.deepEqual(w.projected().slice(-2).map(p=>[p.x,p.y,p.z,p.turn]),[[110,0,0,0],[112,8,5,1]]);
  assert.equal(w.document.placements.at(-1).item,item.id);
  assert.throws(()=>w.removeItem(item.id),/references/);
  w.undo();assert.equal(w.inspectItem(item.id).redo,1);assert.throws(()=>w.removeItem(item.id),/references/);
  w.redo();w.remove([w.document.placements.at(-1).id]);
  assert.equal(w.inspectItem(item.id).undo,1);assert.throws(()=>w.removeItem(item.id),/references/);
  for(let i=0;i<w.historyLimit;i++)w.rename('Bridge '+i);
  assert.equal(w.inspectItem(item.id).undo,0);
  const menu=controls(w);menu.press('library');menu.press('local-'+item.id);menu.press('remove');menu.press('confirm');
  assert.ok(!open().document.items.some(i=>i.id===item.id));
  w.undo();assert.deepEqual(w.inspectItem(item.id).source,info.source);
});

test('keyboard converts a shared box directly into the physical mesh editor and preserves the sibling',()=>{
  const {workshop:w,a}=fixture();
  w.duplicate([a],[100,0,0]);
  const before=w.document,bounds=selectionBounds(before,[a]);
  const ui=controls(w);
  ui.press('select');ui.press('instance-'+a);ui.press('edit');ui.press('convert-mesh');
  assert.equal(ui.page.id,'workshop-mesh');
  assert.deepEqual(selectionBounds(w.document,[a]),bounds);
  assert.equal(w.projected()[0].mesh.faces.length,12);
  assert.equal(w.projected().at(-1).asset,'shape/box');
  const original=before.placements[0],placed=w.document.placements[0];
  assert.deepEqual({...placed,item:original.item},original);
  assert.deepEqual(w.document.items[0],before.items[0]);
  w.undo();assert.deepEqual(w.document,before);
});

test('paired transformations reverse winding on reflection, preserve sibling, reject fractional and out-of-range results',()=>{
  const {workshop:w,c,open}=fixture();
  w.attachDetail([c],triangle);
  w.duplicate([c],[4,8,9]);
  const before=w.document,depth=w.undoDepth;
  assert.throws(()=>w.transformMesh([c],{scale:[1,2,2],divisor:2}),/coordinates/);
  assert.throws(()=>w.transformMesh([c],{scale:[1,65536,1]}),/coordinates/);
  assert.equal(w.document,before);
  const {press,submit}=controls(w);press('select');press('instance-'+c);press('edit');press('mesh');
  press('transform-pair');submit('-2 4 6 2 1 10 20 30');
  const [pair,sibling]=open().projected().slice(-2);
  assert.deepEqual(pair.mesh,{vertices:[[10,20,30],[10,20,31],[13,30,30]],faces:[[0,2,1]]});
  assert.deepEqual(pair.mesh,pair.detail);
  assert.deepEqual(sibling.mesh,triangle);assert.deepEqual(sibling.detail,triangle);
  assert.equal(w.undoDepth,depth+1);
  w.undo();assert.deepEqual(w.document,before);
});

test('keyboard copies to a local fork with colliding identities, stores needed definitions once and undoes only destination',()=>{
  const {workshop:w,a,b,open,canWrite}=fixture(),[second]=w.duplicate([a],[5,0,0]);
  const source=w.document,packet=w.exportPlate();packet.document.name='Other';
  const target=w.importPlate(JSON.stringify(packet),'fork').document;
  w.select(source.id);canWrite(false);
  assert.throws(()=>w.copyTo([a,b,second],target.id,[1,2,3]),/Full/);
  assert.equal(w.document,source);assert.deepEqual(open().documents.find(d=>d.id===target.id),target);
  canWrite(true);
  const {press,submit}=controls(w);
  press('select');press('instance-'+a);press('instance-'+b);press('instance-'+second);
  press('edit');press('assembly');press('copy-to');press('to-'+target.id);submit('500 30 80');
  const copies=w.document.placements.slice(-3);
  assert.equal(w.document.id,target.id);assert.equal(w.document.items.length,target.items.length+2);
  assert.equal(copies[0].item,copies[2].item);
  assert.equal(new Set(w.document.placements.map(p=>p.id)).size,7);
  assert.deepEqual(poses(w).slice(-3),[[510,30,80,0],[512,38,85,1],[515,30,80,0]]);
  const opened=open();
  assert.equal(opened.inspectItem(copies[0].item).source.plate,source.id);
  assert.deepEqual(opened.inspectItem(copies[0].item).source.refs.map(r=>r.placement),[a,second]);
  opened.undo();assert.deepEqual(opened.document,target);
  opened.select(source.id);assert.deepEqual(opened.document,source);
});

test('only a current workshop selection can frame or restore the borrowed observer',()=>{
  const {workshop:w,c}=fixture(),moves=[];
  let view;
  const ctx={show:p=>view=p,currentVisit:()=>{const p=view;return ()=>p===view;},returnTo3D:()=>{view=null;}};
  const show=()=>openWorkshopCommands(ctx,{workshop:w,browser:{},actor:()=>zero,changed:assert.fail,
    frameSelection:value=>moves.push(value),restoreSelectionView:()=>moves.push('restore')});
  const key=id=>view.items.find(k=>k.id===id).run;
  function assembly(){
    show();key('select')();key('instance-'+c)();key('edit')();key('assembly')();
    return key('frame');
  }
  const oldFrame=assembly();show();
  const oldRestore=key('restore-view');
  const replaced=assembly();w.rename('Replaced selection');replaced();
  oldFrame();oldRestore();
  assert.deepEqual(moves,[]);
  const run=assembly();run();run();
  assert.equal(moves.length,1);assert.deepEqual(moves[0].min,[0,0,-5]);assert.deepEqual(moves[0].max,[1,5,-4]);
  show();key('restore-view')();
  assert.equal(moves[1],'restore');
});
