import test from 'node:test';
import assert from 'node:assert/strict';
import {createPieceLibrary,createWorkshop} from '../plate/plate-workshop.js';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {openWorkshopCommands} from '../plate/workshop-commands.js';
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

test('repair moves between exact offending fields, preserves original input and keeps the active plate until valid',async()=>{
  const packet=authored().exportPlate(),store=device(),w=store.open(),ui=keyboard(w),before=w.document;
  packet.document.items.find(i=>i.parts[0].mesh).parts[0].mesh.faces[0]=[0,0,2];
  const item=packet.document.placements[1].item;
  packet.document.placements[1].item='missing';
  packet.document.placements[1].x=2**26;
  const text=JSON.stringify(packet);
  ui.press('import');await ui.file(new Blob([text]));
  assert.equal(ui.page.id,'workshop-repair');
  assert.match(ui.page.description,/mesh\.faces\.0/);
  ui.press('correct');ui.submit('[0,1,2]');
  assert.match(ui.page.description,/placements\.1\.item/);
  ui.press('correct');ui.submit(item);
  assert.match(ui.page.description,/placements\.1\.x/);
  ui.press('original');assert.equal(await ui.download.blob.text(),text);
  assert.equal(w.document,before);assert.equal(store.raw,undefined);
  ui.press('correct');ui.submit('75');
  assert.equal(w.document.placements[1].x,75);
  assert.equal(w.document.placements[1].item,item);
  assert.equal(ui.page.id,'workshop');
  assert.deepEqual(store.open().document,w.document);
  assert.deepEqual(ui.errors,[]);
});

test('repair targets the rejected base color and missing detail vertices without discarding the valid faces',async()=>{
  const source=authored(),packet=source.exportPlate(),index=packet.document.items.findIndex(i=>i.parts[0].detail);
  const part=packet.document.items[index].parts[0],original=structuredClone(part);
  part.baseColor=0x1000000;delete part.detail.vertices;
  const text=JSON.stringify(packet),local=device(),w=local.open(),ui=keyboard(w),before=w.document;
  ui.press('import');await ui.file(new Blob([text]));
  assert.ok(ui.page.description.startsWith('items.'+index+'.parts.0.baseColor '));
  ui.press('correct');assert.equal(ui.page.field.value,'16777216');ui.submit('345');
  assert.ok(ui.page.description.startsWith('items.'+index+'.parts.0.detail.vertices '));
  ui.press('original');assert.equal(await ui.download.blob.text(),text);
  assert.equal(w.document,before);assert.equal(local.raw,undefined);
  ui.press('correct');ui.submit(JSON.stringify(original.detail.vertices));
  assert.deepEqual(local.open().document.items[index].parts[0],{...original,baseColor:345});
  assert.deepEqual(ui.errors,[]);
});

test('rejected mesh fields identify the selected item and row while preserving edits, placement ID and history',()=>{
  const w=authored(),ui=keyboard(w),before=w.document,depth=w.undoDepth;
  const {id,item}=before.placements[0],index=before.items.findIndex(i=>i.id===item);
  ui.press('select');ui.press('instance-'+id);ui.press('edit');ui.press('mesh');ui.press('topology');
  const rows='0 0 0 / 80 0 0 / 0 0 80';
  ui.submit(rows+' | 0 1 8');
  assert.ok(ui.errors.pop().startsWith('items.'+index+'.parts.0.mesh.faces.0 '));
  assert.equal(ui.page.field.value,rows+' | 0 1 8');
  ui.submit('0 0 0 / 80 0 / 0 0 80 | 0 1 2');
  assert.ok(ui.errors.pop().startsWith('items.'+index+'.parts.0.mesh.vertices.1 '));
  assert.equal(w.document,before);assert.equal(w.undoDepth,depth);
  ui.submit(rows+' | 0 2 1');assert.equal(w.document.placements[0].id,id);
  assert.deepEqual(w.projected()[0].mesh.faces,[[0,2,1]]);assert.equal(w.undoDepth,depth+1);
  ui.press('undo');assert.deepEqual(w.document,before);
});
