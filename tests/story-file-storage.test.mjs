import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

const ui=readFileSync(new URL('../plate/plate-ui.js',import.meta.url),'utf8').replace(/\r\n/g,'\n');
const section=(start,end)=>{
  const from=ui.indexOf(start),to=ui.indexOf(end,from+1);
  assert.ok(from>=0 && to>from,start);
  return ui.slice(from,to);
};
const seed={
  file:'Blue',device:'subgame-0',extra:{future:42},
  files:{
    Blue:{map:'doomland',cast:{pads:{doomland:1}},equipment:{saved:12}},
    Teal:{map:'dupeland',legacy:82},Other:{extra:44}
  }
};
function store(){
  let json=JSON.stringify(seed);
  return {
    getItem(){if(this.blockRead)throw Error('read unavailable');return json;},
    setItem(key,value){
      assert.equal(key,'max-level-madness.plate.v1');
      if(this.full)throw Error('quota');
      if(!this.dropped)json=value;
    },
    read:()=>JSON.parse(json)
  };
}
function mount(localStorage,selectDevice=()=>true){
  const knownMaps=new Map(['doomland','dupeland','safeside-jungle'].map(id=>[id,{id,campaign:'Subgame Zero'}]));
  const context={localStorage,knownMaps,device:{},activeFile:null,globPracticeFile:null,toast:()=>{},
    isHollowSoul:()=>false,devices:new Set(['subgame-2']),program:false,updateHud:()=>{},
    game:{selectDevice,getState:()=>({})},
    previousHud:'',loadCabinetScene:(_,go)=>go(),enter:(id,slot,keep,done)=>{context.arrived={id,slot};done();}};
  return runInNewContext([
    section('const slotColors =','function syncWorldPointer('),
    section('function saveStory(',"root.classList.toggle('program'"),
    'function pick(file){',
    section('  const loadFile = (resume) => {',"  const confirm = button('Play selected file'"),
    'loadFile(true);}',
    section('function selectDevice(id,','function pickCabinet('),
    '({preferences,pick, story(file,map,pad){activeFile=file;saveStory(map,{groundDash:true},{pads:{[map]:pad}});},',
    section('  onMonkeyUnlock(){','  readNetworkPressure:'),
    'device:selectDevice,arrival:()=>globalThis.arrived})'
  ].join('\n'),context);
}

for(const file of ['Teal','Magenta'])for(const first of ['Blue',file]){
  test(first+' advances before '+(first==='Blue'?file:'Blue')+' in separate windows',()=>{
    const data=store(),a=mount(data),b=mount(data);
    const blue=()=>a.story('Blue','doomland',3);
    const other=()=>{b.pick(file); b.story(file,'safeside-jungle',1);};
    if(first==='Blue'){blue();other();}else{other();blue();}
    const saved=data.read();
    assert.equal(saved.files.Blue.cast.pads.doomland,3);
    assert.deepEqual(saved.files.Blue.equipment,seed.files.Blue.equipment);
    assert.equal(saved.files[file].map,'safeside-jungle');
    assert.equal(saved.files.Teal.legacy,82);
    assert.equal(saved.file,file);
    assert.deepEqual(saved.extra,seed.extra);
    assert.deepEqual(saved.files.Other,seed.files.Other);
  });
}

test('a stale menu loads the new checkpoint on Play selected file',()=>{
  const data=store(),a=mount(data),b=mount(data);
  a.story('Teal','safeside-jungle',3);
  b.pick('Teal');
  const {id,slot}=b.arrival();
  assert.equal(id,'safeside-jungle');
  assert.equal(slot.cast.pads[id],3);
  assert.equal(b.preferences.files.Teal,slot);
  assert.equal(data.read().files.Teal.cast.pads[id],3);
});

for(const outage of ['blockRead','full','dropped'])test(outage+' keeps unsaved progress for a later write alongside a newer independent slot',()=>{
  const data=store(),a=mount(data),b=mount(data);
  data[outage]=true;
  a.story('Blue','doomland',3);
  assert.deepEqual(data.read(),seed);
  assert.equal(a.preferences.files.Blue.cast.pads.doomland,3);
  data[outage]=false;
  b.story('Teal','safeside-jungle',3);
  a.device('subgame-2');
  const saved=data.read();
  assert.equal(saved.files.Blue.cast.pads.doomland,3);
  assert.equal(saved.files.Teal.map,'safeside-jungle');
  assert.equal(saved.device,'subgame-2');
});

test('a rejected device selection never replaces the saved cabinet or flushes pending changes',()=>{
  const data=store(),a=mount(data,()=>false);
  data.full=true;
  a.story('Blue','doomland',3);
  data.full=false;
  a.device('subgame-2');
  assert.deepEqual(data.read(),seed);
  assert.equal(a.preferences.device,seed.device);
  assert.equal(a.preferences.files.Blue.cast.pads.doomland,3);
});

test('a later setting cannot restore a previously flushed checkpoint',()=>{
  const data=store(),a=mount(data),b=mount(data);
  a.story('Blue','doomland',3);
  b.story('Blue','dupeland',1);
  const before=data.read();
  a.device('subgame-2');
  assert.deepEqual(data.read(),{...before,device:'subgame-2'});
});

for(const first of ['unlock','checkpoint'])test(first+' followed by a separate Jungle save keeps both gains',()=>{
  const data=store(),race=mount(data),story=mount(data);
  const checkpoint=()=>story.story('Teal','safeside-jungle',3);
  if(first==='unlock'){race.onMonkeyUnlock();checkpoint();}else{checkpoint();race.onMonkeyUnlock();}
  const fresh=mount(data).preferences;
  assert.equal(fresh.monkeyBall,true);
  assert.equal(fresh.files.Teal.cast.pads['safeside-jungle'],3);
  assert.deepEqual(data.read().files.Blue,seed.files.Blue);
});

test('storage updates the visible checkpoint and Return key without changing the live story',()=>{
  const data=store(),writer=mount(data),renders=[];
  let dispatch,shown;
  const noop=()=>{},context={
    localStorage:data,raceStorage:data,currentDialog:'zero-file',touchDeck:{pageId:'plate-zero-file'},
    panelBody:{contains:node=>shown?.files===node},
    window:{addEventListener:(type,fn)=>{if(type==='storage')dispatch=fn;}},
    raceRecords:{receive:noop},OBJECT_LOD_KEY:'lod',renderer:{},refreshRendering:noop,reloadLodDistances:noop,
    knownMaps:new Map([['doomland','Doomland'],['dupeland','Dupeland'],['safeside-jungle','Safeside Jungle']]
      .map(([id,name])=>[id,{id,name,campaign:'Subgame Zero'}])),
    document:{createElement:()=>({children:[],append(el){this.children.push(el);},addEventListener:noop})},
    button:(textContent,click)=>({textContent,click,setAttribute:noop,style:{setProperty:noop}}),
    tex:()=>({}),list:(...buttons)=>buttons,
    openDialog:(id,title,location,files,challenge,actions)=>{shown={location,files,back:actions[1]};},
    showDialogKeys:()=>renders.push([shown.location.textContent,shown.back.hidden]),
    activeFile:'Teal',panelJumpButton:null
  };
  const picker=runInNewContext([
    section('const slotColors =','function syncWorldPointer('),
    section('function zeroFiles(','function openHelp('),
    section("window.addEventListener('storage',event=>{",'function openCourseInventory('),
    '({zeroFiles,preferences,preferenceKey})'
  ].join('\n'),context);
  const notify=()=>dispatch({storageArea:data,key:picker.preferenceKey,newValue:JSON.stringify(data.read())});
  picker.zeroFiles({});
  assert.equal(shown.location.textContent,'Resume at Doomland.');
  assert.equal(shown.back.hidden,false);
  // Hidden Search discovery must leave the visible Blue picker in charge.
  picker.zeroFiles({},'Teal',noop);
  writer.story('Blue','safeside-jungle',1);notify();
  assert.deepEqual(renders,[['Resume at Safeside Jungle.',true]]);
  writer.story('Blue','safeside-jungle',3);notify();
  assert.equal(renders.length,1);
  writer.story('Blue','dupeland',1);notify();
  assert.deepEqual(renders[1],['Resume at Dupeland.',false]);
  assert.equal(context.activeFile,'Teal');
  assert.equal(picker.preferences.files.Blue.map,'doomland');
  assert.equal(data.read().files.Blue.map,'dupeland');
  context.currentDialog='other';
  writer.story('Blue','doomland',3);notify();
  assert.equal(renders.length,2);
});
