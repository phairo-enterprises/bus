import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createWorkshop} from '../plate/plate-workshop.js';
import {normalizeEditorDocument} from '../plate/editor-document.js';
import {roomPointToEditor} from '../plate/editor-room-binding.js';
import {editorLibrary} from '../spacetimedb/src/editor-library.mjs';

const packet=JSON.parse(readFileSync(new URL('../plate/room-packets/crosswell-workshop.json',import.meta.url),'utf8'));
const library={entries:[],assets:new Map()};
function device(){
  let raw,serial=0,fail=false;
  const storage={getItem:()=>raw,setItem:(_,value)=>{if(fail)throw Error('Storage full');raw=value;}};
  return {open:()=>createWorkshop({storage,library,makeId:prefix=>prefix+'-'+(++serial)}),
    contents:()=>raw,fail:()=>{fail=true;}};
}
function host(){
  const session='01234567-89ab-4def-8012-3456789abcde';
  function table(index){
    const rows=new Map(),put=row=>{rows.set(row[index],row);return row;};
    return {[index]:{find:key=>rows.get(key),update:put},ordinal:{find:n=>[...rows.values()].find(r=>r.ordinal===n)},insert:put};
  }
  const db={worldAdmission:{sessionKey:{find:key=>({serial:1n,profileKey:key.split('/')[0]})}},
    worldSeat:{id:{find:()=>({body:'{"lastSeen":0}'})}},editorCatalog:table('id'),editorReader:table('owner'),editorPlate:table('id')};
  return (owner,op)=>editorLibrary({db,sender:{toHexString:()=>owner},timestamp:{microsSinceUnixEpoch:1000n}},session,JSON.stringify(op));
}

test('Crosswell room source and original counter binding survive import, edits, export and cold reopen',()=>{
  const disk=device(),workshop=disk.open(),doc=workshop.importDocument(packet,{scale:8});
  const binding=doc.roomBinding,mesh=doc.items[0].parts[0].mesh;
  assert.equal(binding.source.room.id,'starter:A0');
  assert.equal(binding.source.contacts[0].id,'starter:A01:from');
  assert.deepEqual(binding.source.contacts[0].rooms,['starter:A0','starter:A01']);
  assert.equal(binding.source.interactions[0].id,'ASK_COUNTER');
  assert.deepEqual(binding.source,packet);
  assert.equal(mesh.vertices.length,8);assert.equal(mesh.faces.length,12);
  assert.deepEqual(mesh.vertices[0],[0,0,0]);assert.deepEqual(mesh.vertices[6],[128,-2,128]);
  assert.equal(binding.source.room.vertices[6][1],-.25);
  assert.deepEqual(roomPointToEditor(binding,[200,0,-98]),[64,0,64]);
  workshop.rename('Crosswell saved draft');workshop.move(['room-floor'],{x:120,y:32,z:180,turn:1});
  const reopened=disk.open();
  assert.deepEqual(reopened.document.roomBinding, binding);
  assert.deepEqual(reopened.document.placements,[{id:'room-floor',item:'room-floor',x:120,y:32,z:180,turn:1}]);
  const exported=reopened.exportDocument(),other=device().open();other.importDocument(exported);
  assert.deepEqual(other.document,reopened.document);
  assert.deepEqual(normalizeEditorDocument(other.document),other.document);
  const count=other.documents.length;other.importDocument(exported);assert.equal(other.documents.length,count);
  assert.equal(Object.hasOwn(other.document.roomBinding,'journal'),false);
});

test('the original three records import without invented actions; lossy scale and bad bindings leave existing drafts untouched',()=>{
  const disk=device(),w=disk.open(),records=[packet.room,...packet.contacts,...packet.fixtures];
  const doc=w.importDocument(records,{scale:8,source:{fileName:'Crosswell-starter-A0-source-records.json'}});
  assert.deepEqual([doc.roomBinding.source.room,...doc.roomBinding.source.contacts,...doc.roomBinding.source.fixtures],records);
  assert.deepEqual(doc.roomBinding.source.interactions,[]);
  const before=disk.contents(),active=w.document;
  assert.throws(()=>w.importDocument(packet,{scale:1}),/preserves every source coordinate exactly/);
  assert.equal(w.document,active);assert.equal(disk.contents(),before);
  const bad=structuredClone(doc);bad.roomBinding.coordinates.scale=1;
  assert.equal(normalizeEditorDocument(bad),null);
  bad.roomBinding=structuredClone(doc.roomBinding);bad.roomBinding.source.contacts[0].rooms=['unrelated:a','unrelated:b'];
  assert.equal(normalizeEditorDocument(bad),null);
  const malformed=structuredClone(packet);malformed.room.triangles[0]=999;
  assert.throws(()=>w.importDocument(malformed,{scale:8}),/Invalid room packet/);
  assert.equal(disk.contents(),before);
});

test('subtraction cancellation cannot hide a source fraction or change an existing saved draft',()=>{
  const coordinates={origin:[-65535,0,0],scale:1};
  assert.deepEqual(roomPointToEditor({coordinates},[0,0,0]),[65535,0,0]);
  assert.throws(()=>roomPointToEditor({coordinates},[1e-12,0,0]),/exact editor integer/);
  const tiny={schema:packet.schema,source:{fixture:'floating-origin-cancellation'},
    room:{id:'precision:floor',label:'Precision floor',bounds:{minX:-65535,maxX:1e-12,minY:0,maxY:1},
      polygon:[[-65535,0],[1e-12,0],[1e-12,1]],
      vertices:[[-65535,0,0],[1e-12,0,0],[1e-12,0,1]],triangles:[0,2,1],landmarks:[]},
    contacts:[],fixtures:[],interactions:[]};
  const disk=device(),w=disk.open(),active=w.importDocument(packet,{scale:8});
  const before=disk.contents(),count=w.documents.length;
  assert.throws(()=>w.importDocument(tiny,{scale:1}),/preserves every source coordinate exactly/);
  assert.equal(w.document,active);assert.equal(w.documents.length,count);assert.equal(disk.contents(),before);
  assert.deepEqual(disk.open().document,active);
});

test('host publication and item subscription preserve source bindings, including edits from an older geometry-only client',async()=>{
  const run=host(),disk=device(),w=disk.open(),doc=w.importDocument(packet,{scale:8});
  const publish=(document,expectedRevision)=>run('holder',{op:'publish',document,expectedRevision});
  await w.publish({publish},0);
  assert.equal(w.revision,1);
  assert.equal(run('reader',{op:'subscribe',plateId:doc.id,itemId:'room-floor',enabled:true}).ok,true);
  const read=()=>run('reader',{op:'read',cursor:0}).plates[0].document;
  assert.deepEqual(read().roomBinding,doc.roomBinding);
  const old={...doc,name:'Edited on an older client'};delete old.roomBinding;
  const receipt=publish(old,1);
  assert.equal(receipt.revision,2);assert.deepEqual(receipt.roomBinding,doc.roomBinding);
  assert.deepEqual(read().roomBinding,doc.roomBinding);
  w.replaceRemote(run('holder',{op:'read',cursor:0}));
  assert.equal(disk.open().document.name,old.name);
  assert.deepEqual(disk.open().document.roomBinding,doc.roomBinding);
});

test('an older host cannot silently acknowledge or erase a saved source binding',async()=>{
  const disk=device(),w=disk.open(),doc=w.importDocument(packet,{scale:8});
  await assert.rejects(w.publish({publish:async()=>({id:doc.id,revision:1})},0),/did not confirm the source room binding/);
  assert.equal(w.revision,0);assert.deepEqual(disk.open().document.roomBinding,doc.roomBinding);
  await w.publish({publish:async()=>({id:doc.id,revision:1,roomBinding:doc.roomBinding})},0);
  const old={...doc,name:'Geometry-only host update'};delete old.roomBinding;
  w.replaceRemote({plates:[{id:doc.id,owned:true,revision:2,document:old}]});
  assert.deepEqual(disk.open().document.roomBinding,doc.roomBinding);
  assert.equal(w.revision,1);
});

test('failed storage and conflicting imports preserve the selected local draft and its source',()=>{
  const disk=device(),w=disk.open(),doc=w.importDocument(packet,{scale:8}),before=disk.contents();
  assert.throws(()=>w.importDocument({...doc,name:'Conflicting copy'}),/different local draft/);
  assert.equal(disk.contents(),before);
  const active=w.document,count=w.documents.length;disk.fail();
  assert.throws(()=>w.importDocument(packet,{scale:8}),/Storage full/);
  assert.equal(w.document,active);assert.equal(w.documents.length,count);assert.equal(disk.contents(),before);
});

test('the release worker serves the Workshop room packet through verified storage without a network fallback',async()=>{
  const route='/plate/room-packets/crosswell-workshop.json',handlers=new Map(),reads=[];
  const worker=readFileSync(new URL('../map-stream-worker.js',import.meta.url),'utf8').replace(/^import[^\n]+\n/,'');
  const asset={integrity:'sha256-room-source',bytes:4535};
  runInNewContext(worker,{URL,Response,btoa,
    self:{location:new URL('https://example.org/map-stream-worker.js'),addEventListener:(name,fn)=>handlers.set(name,fn)},
    async readMapResource(url,ref){
      reads.push(url);
      if(url.startsWith('/map-stream-manifest.json'))return new Response(JSON.stringify({files:{[route]:asset}}));
      assert.equal(url,route);assert.deepEqual(JSON.parse(JSON.stringify(ref)),asset);
      return new Response(JSON.stringify(packet));
    },fetch(){assert.fail('The source packet must use its verified release asset');}});
  let response;
  handlers.get('fetch')({request:new Request('https://example.org'+route),clientId:'',respondWith:value=>{response=value;}});
  assert(response);assert.deepEqual(await (await response).json(),packet);
  assert.equal(reads.length,2);
});
