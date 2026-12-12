import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {TERRAIN_CHUNKS,TERRAIN_OVERVIEW} from '../plate/courtyard-catalog.js';
import {terrainTemplate} from '../plate/courtyard-stream.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createPieceLibrary,createWorkshop,composeWorkshop,workshopKey} from '../plate/plate-workshop.js';
import {expandWorkshopParts} from '../plate/workshop-parts.js';
import {buildWorkshopMeshes} from '../plate/workshop-geometry.js';
import {workshopPackage,resolveWorkshopPackage} from '../plate/workshop-package.js';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {openWorkshopCommands} from '../plate/workshop-commands.js';

const THREE=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const library=createPieceLibrary([],null),pose={x:180,y:12,z:570,turn:1};
const triangle={vertices:[[0,0,0],[80,0,0],[0,0,80]],faces:[[0,1,2]]};
const detail={vertices:[...triangle.vertices,[40,0,40]],faces:[[0,1,3],[0,3,2]]};

function device(){
  let raw,blocked=false;
  const store={getItem:()=>raw,setItem:(k,v)=>{if(blocked)throw Error('Storage full');raw=v;}};
  return {open:()=>createWorkshop({storage:store,library}),fail:value=>{blocked=value;},get raw(){return raw;}};
}
function authored(){
  const source=device().open();
  source.newPlate('South landing','south');
  const mesh=source.placeMesh('Walkway',triangle,pose,0x123456);
  source.attachDetail([mesh],detail);
  source.recolor([mesh],0x765432);
  source.place(library.entries.find(entry=>entry.id==='shape/box'),{...pose,x:350});
  source.setBudget(4000,2600);
  source.subscribePlate('Field garden');
  return source;
}
function keyboard(workshop,changed=()=>{}){
  let page,picker,download,field;
  const errors=[];
  const document={createElement(tag){
    return Object.assign(new EventTarget(),{tag,append(){},remove(){},select(){},setAttribute(){},click(){
      if(tag==='input')picker=this;
      if(tag==='a')download={filename:this.download,blob:this.href};
    }});
  }};
  const deck={get pageId(){return field?null:page?.id;},get editingField(){return field;},
    openPage(next){page?.onClose();page=next;field=null;},
    openField(input){field=input;},
    openApps(){page?.onClose();page=field=null;}};
  const browser={document,URL:{createObjectURL:blob=>blob,revokeObjectURL(){}},setTimeout:fn=>fn()};
  const toast=note=>errors.push(note);
  const feature=createFeatureKeyboard({ownerDocument:document,append(){}},()=>deck,toast);
  const open=()=>openWorkshopCommands({...feature.begin('Workshop'),toast,returnTo3D:deck.openApps},
    {workshop,changed,actor:()=>({x:80,y:320,z:410}),browser,advanced:assert.fail});
  open();
  return {open,close:deck.openApps,errors,get page(){return page;},get download(){return download;},
    press(id){const item=page.items.find(i=>i.id===id);assert.ok(item&&!item.disabled,id);return item.run();},
    file(file){picker.files=[file];return picker.onchange();},
    submit(value){field.value=value;field.dispatchEvent(Object.assign(new Event('keydown'),{key:'Enter'}));}};
}

test('keyboard export → empty device import → real courtyard draw and contact geometry → keyboard edit and reload',async t=>{
  const original=authored(),sender=keyboard(original);
  sender.press('export');
  assert.equal(sender.download.filename,'south.plate.json');
  const text=await sender.download.blob.text();
  assert.deepEqual(resolveWorkshopPackage(JSON.parse(text)),original.document);
  const isolated=device(),workshop=isolated.open();
  const game=createPlateGame(null,{composeWorldLayout:base=>{
    const parts=workshop.projected();
    return composeWorkshop(base,parts,library,[],workshopKey(JSON.stringify(parts)));
  }});
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  const ui=keyboard(workshop,()=>game.refreshWorldLayout());
  ui.press('import');await ui.file(sender.download.blob);
  assert.deepEqual(ui.errors,[]);
  assert.deepEqual(workshop.document,original.document);
  assert.deepEqual(workshop.budget(),original.budget());
  assert.equal(workshop.revision,0);
  const map=game.getState().map;
  assert.equal(map.space.roundSolids.filter(row=>row.workshop==='south').length,1);
  const stage=new THREE.Group(),resources=[];
  t.after(()=>{for(const r of resources)r.dispose();});
  buildWorkshopMeshes(THREE,stage,r=>(resources.push(r),r),map.worldLayout,[]);
  const owners=stage.children.filter(row=>row.userData.plateId==='south');
  assert.equal(owners.length,2);
  const mesh=owners.find(row=>row.workshopLod);
  assert.equal(mesh.position.x,pose.x);assert.equal(mesh.rotation.y,Math.PI/2);
  assert.equal(mesh.geometry.index.count,3);assert.equal(mesh.workshopLod.detail.index.count,6);
  assert.equal(mesh.material.color.getHex(),0x765432);
  ui.press('import');await ui.file(sender.download.blob);
  assert.equal(workshop.documents.filter(doc=>doc.id==='south').length,1);
  const id=workshop.document.placements[0].id;
  ui.press('select');ui.press('instance-'+id);ui.press('edit');ui.press('move');ui.submit('222 15 570 3');
  assert.equal(game.getState().map.worldLayout.workshopParts.find(p=>p.placement===id).x,222);
  ui.press('done');ui.press('original');
  assert.equal(await ui.download.blob.text(),text);
  const reopened=isolated.open();
  assert.equal(reopened.document.placements[0].id,id);
  assert.equal(reopened.document.placements[0].turn,3);
  assert.equal(reopened.originalPlate,text);
  assert.deepEqual(ui.errors,[]);
});

test('keyboard resize uses effective values, preserves failed edits and refreshes the committed world once',t=>{
  const store=device(),workshop=store.open();
  const entry={name:'Plain ramp',parts:[{asset:'shape/ramp',x:0,y:0,z:0,turn:0}]};
  const id=workshop.place(entry,pose),other=workshop.place(entry,{...pose,x:650});
  const before=workshop.document,raw=store.raw,depth=workshop.undoDepth;
  const game=createPlateGame(null,{composeWorldLayout:base=>{
    const parts=workshop.projected();
    return composeWorkshop(base,parts,library,[],workshopKey(JSON.stringify(parts)));
  }});
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  let updates=0;
  const ui=keyboard(workshop,()=>{updates++;game.refreshWorldLayout();});
  const layout=()=>game.getState().map.worldLayout;
  const previous=layout();
  ui.press('select');ui.press('instance-'+id);ui.press('instance-'+other);ui.press('edit');
  assert.ok(!ui.page.items.some(row=>row.id==='resize'&&!row.disabled));
  ui.page.back();ui.press('instance-'+other);ui.press('edit');ui.press('resize');
  assert.equal(ui.page.field.value,'174 18 87 58 0');
  ui.submit('174 18 87 58 0');assert.equal(workshop.document,before);assert.equal(updates,0);
  ui.press('resize');
  ui.submit('320 24 160 80');ui.submit('320 0 160 80 -20');
  store.fail(true);ui.submit('320 24 160 80 -20');
  assert.equal(ui.errors.length,3);assert.match(ui.errors.at(-1),/Storage full/);
  assert.equal(ui.page.field.value,'320 24 160 80 -20');
  assert.equal(workshop.document,before);assert.equal(store.raw,raw);
  assert.equal(layout(),previous);assert.equal(updates,0);
  store.fail(false);ui.submit('320 24 160 80 -20');
  assert.equal(updates,1);assert.equal(workshop.undoDepth,depth+1);
  assert.notEqual(layout().signature,previous.signature);
  const [edited,unchanged]=layout().workshopParts;
  assert.deepEqual(edited,{...previous.workshopParts[0],size:[320,24,160],rise:[80,-20]});
  assert.deepEqual(unchanged,previous.workshopParts[1]);
  ui.press('resize');assert.equal(ui.page.field.value,'320 24 160 80 -20');
  ui.page.back();ui.press('undo');assert.deepEqual(workshop.document,before);
  ui.press('redo');assert.deepEqual(layout().workshopParts[0],edited);
  ui.press('resize');const stale=ui.page.field;
  ui.page.back();ui.page.back();
  assert.deepEqual(ui.page.items.filter(item=>item.pressed).map(item=>item.id),['instance-'+id]);
  stale.value='10 10 10 0 0';stale.dispatchEvent(Object.assign(new Event('keydown'),{key:'Enter'}));
  assert.equal(updates,3);assert.equal(ui.page.id,'workshop-select');
});

test('resize exposes only relevant fields and refuses a newer draft or a compound selection',()=>{
  const workshop=device().open(),ui=keyboard(workshop);
  const choose=id=>{ui.open();ui.press('select');ui.press('instance-'+id);ui.press('edit');};
  for(const shape of ['box','column','sphere']){
    const entry=library.entries.find(row=>row.id==='shape/'+shape),id=workshop.place(entry,pose);
    choose(id);ui.press('resize');
    assert.equal(ui.page.field.value,entry.parts[0].size.join(' '));
    ui.submit('33 42 61 0 0');assert.match(ui.errors.pop(),/3 integers/);
    ui.submit('33 42 61');assert.deepEqual(workshop.projected().at(-1).size,[33,42,61]);
    ui.press('resize');workshop.rename('New '+shape);
    const before=workshop.document;
    ui.submit('11 22 33');assert.equal(workshop.document,before);
    assert.match(ui.page.description,/Plate changed/);
  }
  const group=workshop.compile(workshop.document.placements.map(p=>p.id),'Compound');
  choose(group);
  assert.match(ui.page.description,/Ungroup|Decompile/);
  assert.ok(!ui.page.items.some(row=>row.id==='resize'&&!row.disabled));
});

test('an authored gallery orientation in a portable file survives reopening without a legacy correction',()=>{
  const gallery=createPieceLibrary([],THREE);
  const parts=gallery.entries.find(row=>row.id==='court/architecture').parts.map(p=>({...p,turn:0}));
  const packet=workshopPackage({schema:1,id:'plate',name:'Gallery',items:[{id:'group',name:'Gallery',parts}],
    placements:[{id:'instance',item:'group',...pose}]});
  let raw;
  const open=()=>createWorkshop({library:gallery,storage:{getItem:()=>raw,setItem:(key,text)=>{raw=text;}}});
  const workshop=open();workshop.importPlate(JSON.stringify(packet));
  workshop.rename('Custom gallery');
  const reopened=open();reopened.undo();
  assert.deepEqual(reopened.document,packet.document);
});

test('keyboard history displays real depth and replays a mesh edit across reload',()=>{
  const isolated=device(),workshop=isolated.open(),ui=keyboard(workshop);
  const shown=()=>ui.page.items.map(row=>row.label);
  assert.match(ui.page.description,/Undo 0 · Redo 0 · Last 32 edits per plate/);
  assert.ok(ui.page.items.find(row=>row.id==='undo').disabled);
  ui.press('place');ui.press('mesh');
  const id=workshop.document.placements[0].id;
  ui.press('mesh');ui.press('detail');ui.press('topology');
  ui.submit('0 0 0 / 80 0 0 / 0 0 80 / 40 0 40 | 0 1 3 / 0 3 2');
  assert.deepEqual(workshop.projected()[0].detail,detail);
  ui.press('move');ui.submit('155 112 425 3');
  ui.press('tint');ui.submit('452123');
  assert.ok(shown().includes('Undo · 4'));
  ui.press('undo');ui.press('undo');ui.press('undo');
  assert.equal(workshop.projected()[0].detail,undefined);
  assert.ok(shown().includes('Redo · 3'));
  ui.press('done');ui.press('undo');
  assert.equal(workshop.document.placements.length,0);
  const reopened=isolated.open(),restored=keyboard(reopened);
  for(let i=0;i<4;i++)restored.press('redo');
  assert.deepEqual(reopened.projected()[0].detail,detail);
  assert.equal(reopened.projected()[0].placement,id);
  assert.equal(reopened.projected()[0].x,155);
  assert.equal(reopened.projected()[0].color,0x452123);
  assert.deepEqual(ui.errors,[]);assert.deepEqual(restored.errors,[]);
});

test('conflicts require a keyboard choice, preserve host state and retain the source of a fork',async()=>{
  const original=authored(),packet=workshopPackage(original.document,42);
  const incoming=JSON.stringify(packet,null,2),blob=new Blob([incoming]);
  const isolated=device(),workshop=isolated.open(),ui=keyboard(workshop);
  workshop.newPlate('Keep','south');
  const initial=workshop.document;
  workshop.replaceRemote({plates:[{owned:true,id:'south',document:initial,revision:7}]});
  const attempt=async()=>{ui.press('import');await ui.file(blob);assert.equal(ui.page.id,'workshop-conflict');};
  await attempt();ui.press('keep');
  assert.deepEqual(workshop.document,initial);
  await attempt();ui.press('fork');
  const fork=workshop.document;
  assert.notEqual(fork.id,'south');assert.equal(workshop.revision,0);
  assert.deepEqual(fork.placements,original.document.placements);
  assert.deepEqual(isolated.open().exportPlate().origin,{id:'south',revision:42});
  assert.equal(isolated.open().originalPlate,incoming);
  assert.deepEqual(workshop.documents.find(d=>d.id==='south'),initial);
  await attempt();ui.press('replace');
  assert.equal(workshop.revision,7);
  assert.deepEqual(workshop.document,original.document);
  assert.equal(workshop.originalPlate,incoming);
  assert.deepEqual(workshop.subscriptions,[]);
  assert.deepEqual(ui.errors,[]);
});

test('unsupported data, mismatched detail bounds, missing sources and failed storage preserve the active draft',()=>{
  const isolated=device(),workshop=isolated.open(),source=authored();
  workshop.rename('Existing draft');
  const before=isolated.raw,active=workshop.document;
  for(const damage of [
    p=>p.document.items.find(i=>i.parts[0].detail).parts[0].detail.vertices[1][0]++,
    p=>p.document.placements[0].item='missing',
    p=>p.source.revision=-1,
    p=>p.document.items[0].parts[0].privatePhoto='private',
    p=>p.document.items[0].parts[0]={asset:'terrain/missing',...pose},
    p=>p.version++
  ]){
    const packet=source.exportPlate();damage(packet);
    assert.throws(()=>workshop.importPlate(JSON.stringify(packet)));
    assert.equal(workshop.document,active);assert.equal(isolated.raw,before);
  }
  assert.equal(JSON.stringify(workshopPackage({...source.document,privatePhoto:'private'})).includes('private'),false);
  isolated.fail(true);
  assert.throws(()=>workshop.importPlate(JSON.stringify(source.exportPlate())),/Storage full/);
  assert.equal(workshop.document,active);assert.equal(isolated.raw,before);
});

test('scene attachments project local, subscribed and community plate content in world order',()=>{
  const workshop=authored(),local=workshop.document;
  const remote={...local,id:'remote',name:'Remote landing'};
  const community={title:'Gallery',ordinal:3,handle:'garden'};
  workshop.replaceRemote({plates:[
    {id:local.id,revision:7,document:{...local,name:'Stale remote'}},
    {id:remote.id,revision:5,document:remote,community:{...community,document:remote}}
  ]});
  const packages=JSON.parse(JSON.stringify(workshop.projectedPackages()));
  assert.deepEqual(packages.map(e=>e.packet.source),[
    {id:'south',revision:0},{id:'remote',revision:5},{id:'remote',revision:5}
  ]);
  assert.equal(packages[0].packet.document.name,local.name);
  assert.deepEqual(packages[2].community,community);
  const pieces=packages.flatMap(row=>expandWorkshopParts(resolveWorkshopPackage(row.packet),row.community));
  assert.deepEqual(pieces,workshop.projected());
  workshop.remove([local.placements[0].id]);
  assert.equal(packages[0].packet.document.placements.length,2);
});

test('only placed terrain needs a verified tile before import, and a stale completion cannot switch drafts',async t=>{
  const source=device().open(),active=TERRAIN_OVERVIEW[0],idle=TERRAIN_OVERVIEW.find(p=>p.owner!==active.owner);
  const insert=id=>source.place(library.entries.find(e=>e.id==='terrain/'+id),pose);
  insert(active.id);
  source.remove([insert(idle.id)]);
  const file=new Blob([JSON.stringify(source.exportPlate())]);
  const store=device(),workshop=store.open();
  workshop.rename('Before import');
  const before=store.raw,ui=keyboard(workshop),requests=[];
  const original=globalThis.location,fetch=globalThis.fetch;
  t.after(()=>{globalThis.fetch=fetch;if(original===undefined)delete globalThis.location;else globalThis.location=original;});
  globalThis.location={origin:'https://workshop.invalid'};
  const tile=TERRAIN_CHUNKS[active.owner];
  const data=await readFile(new URL('..'+tile.url,import.meta.url));
  const read=Promise.withResolvers();
  globalThis.fetch=async(url,options)=>{
    requests.push([url.pathname,options.integrity]);
    if(requests.length===1)throw Error('Offline');
    return read.promise;
  };
  ui.press('import');await ui.file(file);
  assert.match(ui.errors[0],/Unavailable courtyard tile/);
  assert.ok(ui.errors[0].includes(active.id));
  assert.equal(store.raw,before);
  ui.press('import');const pending=ui.file(file);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(requests,[[tile.url,tile.integrity],[tile.url,tile.integrity]]);
  ui.press('rename');
  read.resolve(new Response(data));await pending;
  assert.equal(ui.page.id,'feature-text-entry');assert.equal(store.raw,before);
  assert.equal(terrainTemplate(active.id).id,active.id);
  ui.submit('Ready');ui.press('import');await ui.file(file);
  assert.deepEqual(workshop.document,source.document);
  assert.equal(requests.length,2,'The verified tile can be reused offline');
});

test('placing a ramp validates fields before changing the document or the shared catalog',()=>{
  const store=device(),workshop=store.open(),before=workshop.document;
  let changes=0;
  const ui=keyboard(workshop,()=>changes++);
  const ramp=library.entries.find(e=>e.id==='shape/ramp'),original=structuredClone(ramp);
  ui.press('place');ui.press('find');ui.submit('shape/ramp');ui.press('piece-0');
  const edit=(id,value)=>{ui.press(id);ui.submit(value);};
  edit('size','0 80 90');ui.submit('110 80 90');
  edit('rise','0 -65537');ui.submit('24 -3');
  edit('base','abc');ui.submit('#ff0066');edit('tint','abc001');
  edit('pose','1 2 3 4');ui.submit('-110 125 45 2');ui.press('turn');
  assert.equal(workshop.document,before);assert.equal(changes,0);
  assert.equal(ui.errors.length,4);
  store.fail(true);ui.press('place');
  assert.match(ui.errors.at(-1),/Storage full/);assert.equal(workshop.document,before);
  store.fail(false);ui.press('place');
  const [part]=store.open().projected();
  assert.deepEqual([part.x,part.y,part.z,part.turn],[-110,125,45,3]);
  assert.deepEqual(part.size,[110,80,90]);assert.deepEqual(part.rise,[24,-3]);
  assert.equal(part.color,0xabc001);assert.equal(part.baseColor,0xff0066);
  assert.equal(changes,1);assert.equal(workshop.undoDepth,1);
  ui.press('reset-tint');assert.equal(workshop.projected()[0].color,0xff0066);
  assert.deepEqual(ramp,original);
  ui.press('done');ui.press('place');ui.press('delivery');ui.press('avatar');
  ui.press('place');assert.equal(workshop.document.placements.length,3);
  assert.match(ui.page.description,/1 selected/);
});

test('a paged selection keeps exact IDs, optimizes only the chosen boxes and guards a stale removal',()=>{
  const workshop=device().open(),entry=library.entries.find(e=>e.id==='shape/box');
  const ids=Array.from({length:12},(_,i)=>workshop.place(entry,{x:i*116,y:0,z:0,turn:0}));
  const initial=workshop.document,ui=keyboard(workshop);
  ui.press('select');ui.press('instance-'+ids[9]);ui.press('next');ui.press('instance-'+ids[10]);
  ui.press('edit');ui.page.back();
  assert.match(ui.page.description,/2 selected.*11–12 of 12/);
  assert.ok(ui.page.items.find(item=>item.id==='instance-'+ids[10]).pressed);
  ui.press('edit');ui.press('optimize');ui.submit('Two boxes');
  assert.match(ui.page.description,/8 base vertices recovered/);
  assert.deepEqual(workshop.document.placements.slice(0,-1),initial.placements.filter((_,i)=>i!==9&&i!==10));
  assert.deepEqual(workshop.projected().at(-1).size,[232,24,87]);
  ui.press('undo');assert.deepEqual(workshop.document,initial);
  ui.press('delete');workshop.rename('Changed elsewhere');ui.press('remove');
  assert.match(ui.page.description,/Plate changed/);
  assert.deepEqual(workshop.document.placements,initial.placements);
  ui.press('select');ui.press('all');ui.press('edit');ui.press('compile');ui.submit('Entire plate');
  assert.equal(workshop.document.placements.length,1);
  assert.equal(workshop.projected().length,12);assert.deepEqual(ui.errors,[]);
});

test('Atlas reads, mesh views and obsolete coordinate fields respect the current keyboard visit',async()=>{
  const source=device().open(),store=device(),workshop=store.open(),ui=keyboard(workshop);
  const id=source.placeMesh('Atlas',triangle,pose,0x123456);
  const file=new Blob([JSON.stringify(source.document)]);
  ui.press('atlas');const delayed=Promise.withResolvers();
  const pending=ui.file({size:file.size,text:()=>delayed.promise});
  ui.press('rename');delayed.resolve(await file.text());await pending;
  assert.equal(ui.page.id,'feature-text-entry');assert.equal(workshop.document.placements.length,0);
  ui.page.back();ui.press('atlas');await ui.file(file);
  assert.deepEqual(store.open().document,source.document);
  ui.press('select');ui.press('instance-'+id);ui.press('edit');ui.press('move');
  const prior=ui.page.field;
  ui.page.back();ui.press('mesh');ui.press('plane');
  assert.match(ui.page.description,/X \/ height/);
  prior.value='45 45 45 0';prior.dispatchEvent(Object.assign(new Event('keydown'),{key:'Enter'}));
  assert.equal(ui.page.id,'workshop-mesh');assert.deepEqual(workshop.document,source.document);
  ui.press('detail');ui.page.back();assert.equal(ui.page.title,'Physical mesh');
  ui.press('vertices');ui.submit('0 0 0 / 90 0 0 / 0 0 90');
  assert.equal(store.open().projected()[0].mesh.vertices[1][0],90);
  assert.deepEqual(ui.errors,[]);
});

test('closed and superseded visits cannot import a delayed file or open a stale confirmation',async()=>{
  const workshop=device().open(),ui=keyboard(workshop),initial=workshop.document;
  const content=JSON.stringify(authored().exportPlate());
  const read=Promise.withResolvers();
  ui.press('import');const pending=ui.file({size:content.length,text:()=>read.promise});
  ui.close();ui.open();ui.press('rename');
  read.resolve(content);await pending;
  assert.equal(ui.page.id,'feature-text-entry');
  assert.equal(workshop.document,initial);
  ui.submit('Still active');assert.equal(workshop.document.name,'Still active');
  const previous=Promise.withResolvers();
  ui.press('import');const older=ui.file({size:content.length,text:()=>previous.promise});
  ui.press('import');previous.resolve(content);await older;
  assert.equal(workshop.document.name,'Still active');
  assert.deepEqual(ui.errors,[]);
});
