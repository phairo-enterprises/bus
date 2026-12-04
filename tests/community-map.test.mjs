import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {editorLibrary} from '../spacetimedb/src/editor-library.mjs';
import {composeWorkshop,createWorkshop,createPieceLibrary} from '../plate/plate-workshop.js';
import {plateAt} from '../plate/tectonic-plates.js';
import {createLocalPlates} from '../plate/local-link-plates.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {buildWorkshopMeshes} from '../plate/workshop-geometry.js';
import {worldSpace,buildHollowCutDetails} from '../plate/world-landmarks.js';
import {hollowSoulSupercuts} from '../plate/hollow-soul-supercuts.js';
const THREE=createRequire(import.meta.url)('../vendor/three-r128.min.js');

function table(key='id',indices=[]){
  const rows=new Map(),put=row=>{rows.set(row[key],row);return row;};
  const table={insert:put,[key]:{find:id=>rows.get(id),update:put}};
  for(const index of indices)table[index]={find:value=>[...rows.values()].find(row=>row[index]===value)};
  return table;
}
const session='01234567-89ab-4def-8012-3456789abcde';
const at={x:27,y:48,z:20,turn:0};
const originals=[{id:'halo',title:'Halo',destination:'museum-halo'},{id:'gears',title:'Gears of War',destination:'community/road'}];
function candidate(id){return {schema:1,id,name:'Saved map',items:[
  {id:'square',name:'Plaza',parts:[{...at,asset:'shape/box',size:[100,10,90]}]},
  {id:'ramp',name:'Exit',parts:[{...at,asset:'shape/ramp',size:[80,10,80],rise:[16,0]}]}],
  placements:[{...at,id:'plaza',item:'square'},{...at,x:250,id:'exit',item:'ramp'}]};}

test('two independent plates join a game city through free excerpt choices while paid handles survive rename and replay',()=>{
  const db={worldAdmission:{sessionKey:{find:key=>({serial:1n,profileKey:key.split('/')[0]})}},
    worldSeat:{id:{find:()=>({body:'{"lastSeen":0}'})}},editorCatalog:table(),editorReader:table('owner'),
    editorPlate:table('id',['ordinal']),communityPlate:table('id',['handleKey']),communityBallot:table(),
    globPlayer:table('owner'),currencyReceipt:table()};
  const run=(sender,request)=>editorLibrary({db,sender:{toHexString:()=>sender},timestamp:{microsSinceUnixEpoch:1000n}},session,JSON.stringify(request));
  const name=(plateId,handle,expectedRevision)=>({op:'nameCommunity',plateId,handle,title:'Gears of War',expectedRevision});
  const pick=(plateId,itemId,enabled=true)=>({op:'chooseExcerpt',plateId,itemId,enabled});
  for(const sender of ['a','b']){
    assert.equal(run(sender,{op:'publish',document:candidate(sender),expectedRevision:0}).revision,1);
    assert.equal(run(sender,name(sender,sender,0)).code,'insufficient_balance');
    db.globPlayer.insert({owner:sender,balance:5n,mined:10n});
    assert.equal(run(sender,name(sender,sender,0)).ok,true);
  }
  assert.equal(run('b',name('a','taken',1)).code,'plate_owner');
  assert.equal(run('b',name('b','Ａ',1)).code,'plate_handle_taken');
  assert.equal(run('a',name('a','a',0)).ok,true);
  assert.equal(db.globPlayer.owner.find('a').balance,4n);
  const read=()=>run('observer',{op:'read',cursor:0});
  assert.equal(read().plates[0].community.document,undefined);
  assert.equal(run('reader',pick('a','square')).ok,true);
  assert.equal(run('reader',pick('a','square')).ok,true);
  assert.equal(run('reader',pick('b','ramp')).ok,true);
  assert.equal(run('second',pick('a','square')).ok,true);
  assert.equal(run('reader',pick('a','square',false)).ok,true);
  assert.equal(run('a',name('a','renamed',1)).revision,2);
  assert.equal(db.globPlayer.owner.find('a').balance,3n);
  assert.equal(db.globPlayer.owner.find('a').mined,10n);
  assert.equal(db.globPlayer.owner.find('reader'),undefined);
  const snapshot=read();
  assert.deepEqual(snapshot.plates[0].community.counts,[['square',1]]);
  assert.equal(snapshot.plates[0].community.handle,'renamed');
  assert.equal(snapshot.plates[0].document,undefined);
  const library={entries:[],assets:new Map()},editor=createWorkshop({library,storage:{getItem:()=>null,setItem(){}}});
  editor.replaceRemote(snapshot);
  const cities=createLocalPlates();cities.setExamples(originals);
  const pieces=editor.projected(),layout=composeWorkshop(cities.layout,pieces,library,[],'public');
  assert.equal(pieces.length,2);
  const [first,second]=layout.space.plates.filter(p=>p.workshop?.startsWith('community/'));
  assert.equal(first.maxX,second.minX);
  assert.equal(first.maxZ,second.maxZ);
  assert.equal(first.minX,layout.places.find(p=>p.id==='gears').x+116);
  cities.setExamples([{id:'gears',title:'Gears of War'}, {id:'one-piece',title:'One Piece'}]);
  const rotated=composeWorkshop(cities.layout,pieces,library,[],'public');
  const attached=rotated.space.plates.filter(p=>p.workshop?.startsWith('community/'));
  assert.equal(Math.min(...attached.map(p=>p.minX)),rotated.places.find(p=>p.exampleId==='gears').x+116);
  assert.equal(plateAt({space:{plates:[first,second]}},first.minX+10,first.maxZ-10).id,first.id);
  run('second',pick('a','square',false));editor.replaceRemote(read());
  assert.deepEqual(editor.projected().map(p=>p.plateId),['community/b']);
  // A stock pre-community editor can republish. Its revision cannot revive
  // another player's old endorsement after an item was removed then recreated.
  const deleted=candidate('b');deleted.placements=deleted.placements.filter(p=>p.item!=='ramp');
  assert.equal(run('b',{op:'publish',expectedRevision:1,document:deleted}).revision,2);
  assert.equal(read().plates[1].community.document,undefined);
  assert.equal(run('reader',pick('b','ramp')).code,'excerpt_missing');
  assert.equal(run('b',{op:'publish',expectedRevision:2,document:candidate('b')}).revision,3);
  assert.deepEqual(run('reader',{op:'read',cursor:0}).plates[1].community.choices,[]);
  assert.equal(read().plates[1].community.document,undefined);
  assert.equal(run('reader',pick('b','ramp')).ok,true);
  assert.deepEqual(read().plates[1].community.counts,[['ramp',1]]);
});

test('two independent clients see the city excerpt, collider and grounded sphere move together to the new slot',()=>{
  const piece={plateId:'community/road',placement:'ramp',serial:0,asset:'shape/ramp',x:224,y:10,z:0,turn:0,
    size:[100,12,90],rise:[20,0],community:{title:'Gears of War',ordinal:1}};
  const library={entries:[],assets:new Map()},compose=base=>composeWorkshop(base,[piece],library,[],'road');
  const cities=createLocalPlates();cities.setExamples(originals);cities.vote('gears',10);
  const game=createPlateGame(null,{composeWorldLayout:compose});game.start({mode:'play'});game.setWorldLayout(cities.layout);
  const slab=()=>game.getState().map.space.plates.find(p=>p.workshop===piece.plateId);
  const p=slab(),dx=50,dz=30;
  game.placeActor({x:p.minX+dx,y:p.floor-10,z:p.minZ+dz},{arrival:true});
  assert.ok(game.getState().actor.grounded);
  const stage=new THREE.Group();buildWorkshopMeshes(THREE,stage,r=>r,game.getState().map.worldLayout,[],null);
  const bounds=()=>new THREE.Box3().setFromObject(stage),check=()=>{
    const b=bounds(),actor=game.getState().actor;
    assert.equal(b.min.x,p.minX);assert.equal(b.max.z,p.maxZ);
    assert.deepEqual([actor.x,actor.y,actor.z],[p.minX+dx,p.floor-10,p.minZ+dz]);
    assert.ok(actor.grounded);
  };
  check();
  game.advanceCityDrift(cities,118,false);check();
  const late=createLocalPlates(cities.snapshot());late.setExamples(originals);
  const lateSlab=compose(late.layout).space.plates.find(s=>s.workshop===piece.plateId);
  assert.deepEqual([lateSlab.minX,lateSlab.minZ],[p.minX,p.minZ]);
  game.advanceCityDrift(cities,1400,false);late.advance(1400);game.step(1);check();
  assert.deepEqual([lateSlab.minX,lateSlab.minZ],[p.minX,p.minZ]);
  assert.equal(game.getState().actor.inVoid,false);
});

test('Halo excerpts follow Halo in the east berth; another game detaches and a grounded rider follows footprint growth',()=>{
  const halo={id:'halo',title:'Halo',destination:'museum-halo'};
  const dark={id:'dark-souls',title:'Dark Souls',destination:'museum-dark-souls'};
  const published=(id,title)=>({plateId:'community/'+id,placement:'floor',serial:0,asset:'shape/box',x:224,y:0,z:0,
    size:[80,8,90],turn:0,community:{title,handle:'Independent '+id,ordinal:1}});
  const parts=[published('halo-map','Halo'),published('gears-map','Gears of War')];
  const compose=base=>composeWorkshop(base,parts,{entries:[],assets:new Map()},[],'map');
  const cities=createLocalPlates();cities.setExamples([dark,halo]);
  const game=createPlateGame(null,{composeWorldLayout:compose});
  game.start({mode:'play'});game.setWorldLayout(cities.layout);
  const map=()=>game.getState().map;
  const slab=id=>map().space.plates.find(s=>s.workshop==='community/'+id);
  const source=()=>map().worldLayout.workshopParts.find(p=>p.plateId==='community/halo-map');
  const city=()=>cities.places.find(p=>p.exampleId==='halo');
  assert.equal(city().id,'gears');
  assert.equal(slab('halo-map').maxX,city().x-116);
  assert.equal(slab('gears-map').maxX,-1100);
  const prior=slab('halo-map'),x=prior.minX+40,z=prior.minZ+40;
  assert.ok(game.placeActor({x,y:prior.floor,z},{arrival:true}));
  assert.equal(game.getState().actor.grounded,true);
  for(let n=1;n<=2;n++){
    assert.ok(cities.recordNewsArrival({readerId:'resident-'+n,readTick:0,arrivalTick:n,compilationId:'halo',plateId:'gears'}));
    game.setWorldLayout(cities.layout);
    const p=slab('halo-map');
    assert.equal(p.maxX,city().x-city().cityTectonics.halfWidth);
    assert.equal(source().community.handle,'Independent halo-map');
    assert.equal(source().travel.city.exampleId,'halo');
    const stage=new THREE.Group();
    buildWorkshopMeshes(THREE,stage,r=>r,{workshopParts:[source()]},[],null);
    const bounds=new THREE.Box3().setFromObject(stage);
    assert.equal(bounds.max.x,p.maxX);
    assert.equal(bounds.max.z,p.maxZ);
    assert.deepEqual([game.getState().actor.x,game.getState().actor.z],[p.minX+40,p.minZ+40]);
    assert.equal(game.getState().actor.grounded,true);
  }
  const functional={id:'approach',title:'Approach choices',destination:'museum-halo',
    members:[{id:'halo',series:'Halo'},{id:'gears',series:'Gears of War'}]};
  cities.setExamples([dark,functional]);game.setWorldLayout(cities.layout);
  const nested=map().worldLayout.workshopParts;
  assert.equal(nested.find(p=>p.plateId==='community/gears-map').travel.city.exampleId,'approach');
  assert.equal(nested.find(p=>p.plateId==='community/halo-map').travel.city.exampleId,'approach');
  assert.equal(slab('gears-map').maxX,slab('halo-map').minX);
});

test('a community-selected native Hollow Soul room keeps its rotated source footprint, scenery, markers and sign',()=>{
  const context={fillRect(){},fillText(){},measureText:()=>({width:40})};
  const native=hollowSoulSupercuts.find(p=>p.entranceName&&p.fixtures.length&&p.markers.length);
  const library=createPieceLibrary([]),asset='terrain/'+native.id;
  const pieces=[{plateId:'community/native',placement:'room',serial:0,asset,x:12,y:8,z:92,turn:1,
    community:{title:'Hollow Soul',ordinal:8}}];
  const layout=composeWorkshop(null,pieces,library,[],'native');
  const slab=layout.space.plates.find(p=>p.workshop==='community/native');
  assert.equal(slab.sourceRoom,native.sourceRoom);
  assert.equal(slab.supercutId,native.supercutId);
  assert.equal(slab.maxX-slab.minX,native.maxZ-native.minZ);
  assert.equal(slab.maxZ-slab.minZ,native.maxX-native.minX);
  assert.equal(worldSpace.plates.filter(p=>p.supercutId===native.supercutId).length,5);
  const part=layout.workshopParts[0],stage=new THREE.Group(),expected=new THREE.Group(),details=new THREE.Group();
  const oldDocument=Object.getOwnPropertyDescriptor(globalThis,'document');
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}});
  try{
    buildWorkshopMeshes(THREE,stage,r=>r,layout,[],globalThis.document);
    buildHollowCutDetails(THREE,details,r=>r,[native]);
  }finally{if(oldDocument)Object.defineProperty(globalThis,'document',oldDocument);else delete globalThis.document;}
  details.position.set(-native.minX,native.floor,-native.minZ);
  expected.add(details);expected.position.set(part.x,part.y-430,part.z);expected.rotation.y=Math.PI/2;
  function samples(root){
    const points=new Set(),signs=[];root.updateMatrixWorld(true);
    const key=v=>v.toArray().map(n=>Math.round(n*1000)).join('/');
    root.traverse(o=>{
      if(o.isSprite){signs.push(key(o.getWorldPosition(new THREE.Vector3())));return;}
      if(!o.isMesh)return;
      const vertices=o.geometry.getAttribute('position');
      for(let i=0;i<vertices.count;i++)points.add(key(new THREE.Vector3().fromBufferAttribute(vertices,i).applyMatrix4(o.matrixWorld)));
    });
    return {points,signs};
  }
  const seen=samples(stage),source=samples(expected);
  assert.deepEqual(seen.signs,source.signs);assert.equal(source.signs.length,1);
  assert.ok(source.points.size>16);
  for(const point of source.points)assert.ok(seen.points.has(point),'Native fixture or marker vertex missing: '+point);
  const generic={...pieces[0],asset:'shape/box',size:[4096,8,512],community:{title:'Other game',ordinal:2}};
  const placed=composeWorkshop(null,[generic],library,[],'other').space.plates.at(-1);
  assert.ok(placed.maxX<Math.min(...hollowSoulSupercuts.map(p=>p.minX)));
});
