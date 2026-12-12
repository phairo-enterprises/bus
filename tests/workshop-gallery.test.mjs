import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {buildCourt} from '../plate/arcade-court.js';
import {createPieceLibrary,createWorkshop,workshopKey} from '../plate/plate-workshop.js';
import {buildWorkshopMeshes} from '../plate/workshop-geometry.js';
import {startingDistrictEntrances} from '../plate/starting-district.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const strips=[53,54,55,56,57];

test('painted gallery bays turn the original workshop strip without changing saved pieces',()=>{
  const resources=new Set(),own=r=>(resources.add(r),r),stage=new T.Group();
  const size=object=>new T.Box3().setFromObject(object).getSize(new T.Vector3()).toArray().map(Math.round);
  function workshopSize(part){
    const group=new T.Group();
    buildWorkshopMeshes(T,group,own,{workshopParts:[part]},[],null);
    return size(group);
  }
  try{
    buildCourt(T,stage,own,own(new T.BoxGeometry(1,1,1)),{workshopCatalog:true});
    const library=createPieceLibrary([],T),architecture=library.entries.find(e=>e.id==='court/architecture');
    for(const entry of startingDistrictEntrances){
      assert.ok(library.assets.has('terrain/'+entry.districtFloor));
      assert.equal(library.assets.has('landmark/'+entry.id+'/body'),false);
    }
    for(const i of strips){
      const mesh=stage.children[i],part=architecture.parts[i];
      assert.equal(mesh.userData.plateId,'west-cabinet-gallery');
      assert.deepEqual(size(mesh),[51,0,3]);
      assert.equal(mesh.material.map,null);
      assert.equal(part.asset,'court/'+i);
      assert.deepEqual(workshopSize(part),[51,0,3]);
      const single=library.entries.find(e=>e.id===part.asset);
      assert.deepEqual(workshopSize(single.parts[0]),[51,0,3]);
      for(const turn of [0,1,2,3]){
        assert.deepEqual(workshopSize({...part,turn}),turn%2?[51,0,3]:[3,0,51]);
      }
    }
  }finally{for(const r of resources)r.dispose();}
});

test('the identifiable first gallery architecture group survives reload and subscription at its original orientation',()=>{
  const library=createPieceLibrary([],T);
  const group=library.entries.find(e=>e.id==='court/architecture');
  const parts=group.parts.map(p=>({...p,turn:0,color:0x765432}));
  const document={schema:1,id:'plate',name:'Saved',items:[{id:'group',name:'Recolored arcade',parts}],
    placements:[{id:'instance',item:'group',x:90,y:11,z:17,turn:2}]};
  let value=JSON.stringify({active:'plate',documents:[{document,revision:1,
    committed:workshopKey(JSON.stringify(document))}]});
  const storage={getItem:()=>value,setItem:(_,raw)=>{value=raw;}};
  const local=createWorkshop({storage,library});
  const check=parts=>{
    assert.deepEqual(strips.map(i=>parts[i].turn),[3,3,3,3,3]);
    assert.ok(strips.every(i=>parts[i].color===0x765432));
    assert.equal(parts[52].turn,2);
  };
  check(local.projected());
  const remote=createWorkshop({storage:{getItem:()=>null,setItem(){}},library});
  remote.replaceRemote({plates:[{id:'plate',document,community:{title:'Arcade',ordinal:1,document}}]});
  const projected=remote.projected();
  check(projected.filter(p=>!p.community));
  check(projected.filter(p=>p.community));
  assert.equal(remote.entries().find(e=>e.id==='plate/group').parts[53].turn,1);
  const revised={...document,name:'Owner revision 2'};
  local.replaceRemote({plates:[{id:'plate',owned:true,revision:2,document:revised}]});
  assert.equal(local.document.name,revised.name);
  assert.equal(document.items[0].parts[53].turn,0);
  const different=structuredClone(document);
  different.items[0].parts[56].x++;
  remote.replaceRemote({plates:[{id:'plate',document:different}]});
  assert.deepEqual(strips.map(i=>remote.projected()[i].turn),[2,2,2,2,2]);
});
