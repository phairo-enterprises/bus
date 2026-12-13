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
function store(json=JSON.stringify(seed)){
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
  let buttons;
  const context={localStorage,knownMaps,device:{},activeFile:null,globPracticeFile:null,toast:()=>{},
    document:{createElement:()=>({children:[],append(el){this.children.push(el);},addEventListener(){}})},
    button:(textContent,click)=>({textContent,click,setAttribute(){},style:{setProperty(){}}}),
    tex:()=>({}),list:(...buttons)=>buttons,panelJumpButton:null,
    openDialog:(id,title,location,files,challenge,actions)=>{buttons=actions;},
    play:(entrance=false)=>buttons[entrance?1:0].click(),
    isHollowSoul:()=>false,devices:new Set(['subgame-2']),program:false,updateHud:()=>{},
    game:{selectDevice,getState:()=>({}),storyCast:()=>({pads:{}})},
    previousHud:'',loadCabinetScene:(_,go)=>go(),enter:(id,slot,keep,done)=>{context.arrived={id,slot};done();}};
  return runInNewContext([
    section('const slotColors =','function syncWorldPointer('),
    section('function saveStory(',"root.classList.toggle('program'"),
    section('function zeroFiles(','function openHelp('),
    'function show(file){zeroFiles(device,file);} function pick(file){show(file);play();}',
    section('function selectDevice(id,','function pickCabinet('),
    '({preferences,show,play,pick, story(file,map,pad){activeFile=file;saveStory(map,{groundDash:true},{pads:{[map]:pad}});},',
    section('  onEquipment(equipment){','  onAbility(map, abilities)'),
    'frame(){const state={mode:"play",map:{campaign:"Subgame Zero"},mapId:globalThis.arrived.id,abilities:{groundDash:false}};',
    section("  if (state.mode === 'play' && activeFile && state.map.campaign === 'Subgame Zero') {",'\n}\n\nconst bindings ='),
    '},',
    section('  onMonkeyUnlock(){','  readNetworkPressure:'),
    'device:selectDevice,arrival:()=>globalThis.arrived})'
  ].join('\n'),context);
}

for(const file of ['Blue','Teal'])for(const recover of ['before frame','after frame']){
  test(file+' keeps a previously unreadable checkpoint on recovery '+recover,()=>{
    const data=store();
    data.blockRead=true;
    const shell=mount(data);
    shell.pick(file);
    assert.equal(shell.arrival().id,'safeside-jungle');
    if(recover==='before frame')data.blockRead=false;
    shell.frame();
    shell.onEquipment({saved:2});
    data.blockRead=false;
    shell.device('subgame-2');
    assert.deepEqual(data.read().files,seed.files);
    assert.equal(data.read().device,'subgame-2');
    assert.deepEqual(data.read().extra,seed.extra);
    shell.pick(file);
    assert.equal(shell.arrival().id,seed.files[file].map);
    assert.deepEqual(JSON.parse(JSON.stringify(shell.arrival().slot)),seed.files[file]);
    shell.story(file,'dupeland',2);
    assert.equal(data.read().files[file].cast.pads.dupeland,2);
  });
}

for(const entrance of [true,false])test('a read failure on Play retains the shown file on '+(entrance?'Return':'Resume'),()=>{
  const data=store();
  data.blockRead=true;
  const shell=mount(data);
  data.blockRead=false;
  shell.show('Blue');
  data.blockRead=true;
  shell.play(entrance);
  const {id,slot}=shell.arrival();
  assert.equal(id,entrance?'safeside-jungle':'doomland');
  assert.equal(slot.equipment.saved,12);
  shell.frame();
  data.blockRead=false;
  shell.device('subgame-2');
  assert.equal(data.read().files.Blue.equipment.saved,12);
  assert.equal(data.read().files.Blue.map,id);
});

test('a new color can still start locally and save after the first successful read',()=>{
  const data=store();
  data.blockRead=true;
  const shell=mount(data);
  shell.pick('Magenta');
  shell.frame();
  shell.onEquipment({saved:17});
  data.blockRead=false;
  shell.device('subgame-2');
  const saved=data.read().files;
  assert.equal(saved.Magenta.equipment.saved,17);
  assert.equal(saved.Magenta.map,'safeside-jungle');
  assert.deepEqual(saved.Blue,seed.files.Blue);
});

test('no unrelated save can normalize an unreadable story record into an empty one',()=>{
  for(const raw of ['{','[]','null','false','{"files":[],"other":2}','{"files":null}','{"files":"damaged"}']){
    const data=store(raw),shell=mount(data);
    shell.pick('Blue');shell.frame();shell.device('subgame-2');
    assert.equal(data.getItem(),raw);
  }
  const raw='{"files":[],"monkeyBall":true,"device":"subgame-0"}';
  const data=store(raw),shell=mount(data);
  assert.equal(shell.preferences.monkeyBall,true);
  assert.equal(shell.preferences.device,'subgame-0');
  shell.pick('Blue');shell.frame();shell.device('subgame-2');
  assert.equal(data.getItem(),raw);
});

test('readback failure after a real write keeps later progress eligible',()=>{
  const data=store(),shell=mount(data);
  shell.pick('Blue');
  const write=data.setItem;
  data.setItem=function(key,value){
    write.call(this,key,value);
    this.blockRead=true;
  };
  shell.story('Blue','dupeland',2);
  assert.equal(data.read().files.Blue.cast.pads.dupeland,2);
  shell.onEquipment({saved:17});
  data.blockRead=false;
  data.setItem=write;
  shell.story('Blue','dupeland',3);
  assert.equal(data.read().files.Blue.cast.pads.dupeland,3);
  assert.equal(data.read().files.Blue.equipment.saved,17);
});

test('retrying an earlier pending checkpoint cannot replace a newer save of the same color',()=>{
  const data=store(),local=mount(data),other=mount(data);
  local.pick('Blue');
  data.dropped=true;
  local.story('Blue','safeside-jungle',1);
  local.onEquipment({saved:2});
  data.dropped=false;
  other.pick('Blue');
  other.story('Blue','dupeland',3);
  const confirmed=data.read().files.Blue;
  assert.equal(confirmed.cast.pads.dupeland,3);
  local.device('subgame-2');
  local.onEquipment({saved:7});
  assert.deepEqual(data.read().files.Blue,confirmed);
  local.pick('Blue');
  assert.equal(local.arrival().id,'dupeland');
  local.onEquipment({saved:21});
  const checkpoint=data.read().files.Blue;
  assert.equal(checkpoint.equipment.saved,21);
  assert.deepEqual(checkpoint.cast,confirmed.cast);
  assert.equal(checkpoint.map,confirmed.map);
});

for(const route of ['device','reselect','reopen during outage','equipment']){
  test('another window confirms the original Blue contents again before a delayed '+route,()=>{
    const data=store(),a=mount(data),b=mount(data);
    b.pick('Blue');b.story('Blue','doomland',1);
    a.pick('Blue');
    const original=data.read().files.Blue;
    const set=data.setItem;
    data.setItem=function(key,value){
      set.call(this,key,value);
      this.blockRead=true;
    };
    if(route==='equipment')a.onEquipment({saved:7});
    else a.story('Blue','dupeland',2);
    data.setItem=set;data.blockRead=false;
    const accepted=data.read().files.Blue;
    b.pick('Blue');
    assert.deepEqual(JSON.parse(JSON.stringify(b.arrival().slot)),accepted);
    if(route==='reopen during outage'){
      b.story('Blue','safeside-jungle',3);
      a.show('Blue');
      data.blockRead=true;a.play();data.blockRead=false;
      assert.equal(a.arrival().id,'safeside-jungle');
    }
    if(route==='equipment'){
      b.onEquipment({saved:17});
      b.onEquipment({saved:12});
    }else b.story('Blue','doomland',1);
    const confirmed=data.read().files.Blue;
    assert.deepEqual(confirmed.cast,original.cast);
    assert.deepEqual(confirmed.equipment,original.equipment);
    assert.ok(confirmed.checkpointRevision>accepted.checkpointRevision);
    assert.ok(accepted.checkpointRevision>original.checkpointRevision);
    if(route==='reselect')a.pick('Blue');
    else a.device('subgame-2');
    assert.deepEqual(data.read().files.Blue,confirmed);
    assert.deepEqual(JSON.parse(JSON.stringify(b.preferences.files.Blue)),confirmed);
    assert.deepEqual(data.read().files.Teal,seed.files.Teal);
    assert.deepEqual(data.read().files.Other,seed.files.Other);
  });
}

test('new installations and earlier preference files without a story can create a checkpoint',()=>{
  for(const raw of [null,'{"monkeyBall":true,"extra":23}']){
    const data=store(raw),shell=mount(data);
    shell.pick('Blue');
    shell.frame();
    assert.equal(data.read().files.Blue.map,'safeside-jungle');
    if(raw)assert.equal(data.read().extra,23);
  }
});

test('an unreadable individual color survives changes to an independent slot',()=>{
  for(const value of [null,42,[],'unknown']){
    const data=store(JSON.stringify({...seed,files:{...seed.files,Blue:value}})),shell=mount(data);
    shell.pick('Blue');shell.frame();
    shell.pick('Teal');shell.story('Teal','dupeland',2);
    assert.deepEqual(data.read().files.Blue,value);
    assert.equal(data.read().files.Teal.cast.pads.dupeland,2);
  }
});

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
