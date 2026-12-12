import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../app/src/main/origin-transfer.js',import.meta.url),'utf8').trim();
const game='max-level-madness.plate.v1',edition='max.world.graphics-edition.v1',race='max.plate.race-best.v1/spiral/1/90';
const unknown='max.spacetime.identity.v1:fixture',scene='wf-local-save-v1',demo='max.local-demo.player-scene.v1';
const workshop='max.tectonic-workshop.v1',housing='max.sandbox.housing.v1';
const encode=JSON.stringify;
function profile(rows=[]) {
  const data=new Map(rows),reads=[],writes=[];
  const localStorage={
    get length(){return data.size;},key:i=>Array.from(data.keys())[i],
    getItem(key){reads.push(key);return data.get(key)??null;},
    setItem(key,value){writes.push(key);data.set(key,value);}
  };
  const evaluate=suffix=>JSON.parse(encode(runInNewContext(source+suffix,{localStorage})));
  return {data,reads,writes,localStorage,collect:()=>evaluate('.collect()'),
    restore:rows=>evaluate('.restore(JSON.parse('+encode(encode(rows))+'))')};
}

test('game copies are additive, checked twice and idempotent after interrupted writes',()=>{
  const rows=[[edition,'4.0'],[race,'1'],[game,encode({file:'Blue',files:{Blue:{map:'safeside'}}})]];
  const from=profile(rows),to=profile([[edition,'5.0']]),write=to.localStorage.setItem;
  const packet=from.collect();
  assert.deepEqual(packet,rows);
  to.localStorage.setItem=(key,value)=>{if(key===race)throw Error('quota');write(key,value);};
  assert.deepEqual(to.restore(packet),{copied:1,conflicts:1,failed:1});
  to.localStorage.setItem=write;
  assert.deepEqual(to.restore(packet),{copied:1,conflicts:1,failed:0});
  assert.deepEqual(to.restore(packet),{copied:0,conflicts:1,failed:0});
  assert.deepEqual(to.writes,[game,race]);
  assert.equal(to.data.get(edition),'5.0');
  assert.deepEqual([...from.data],rows);
  assert.deepEqual(from.writes,[]);
  const blocked=profile();
  blocked.localStorage.setItem=()=>{};
  assert.equal(blocked.restore(packet).failed,3);
});

test('private keys are never read, mixed identity stays local and unknown input cannot be imported',()=>{
  const blocked=[[unknown,'fixture'],['max.chat.device.transcript.v1','[]'],['wf-world-profile-v1:abc','abc'],
    ['max.local-demo.receipt.v1','{}'],['hollow-soul.direct-seat.v1.test','{}'],['max.wait-rooms.device.v1','{}']];
  const from=profile([...blocked,[game,encode({runnerName:'sample',files:{},driving:{token:'fixture'}})]]);
  assert.deepEqual(from.collect(),[[game,'{"files":{}}']]);
  assert.deepEqual(from.reads,[game]);
  const to=profile();
  const invalid=[...blocked,[game,'{"files":{"Blue":{"api_key":"fixture"}}}'],[game,'{"files":{"__proto__":{}}}'],
    ['max.command-board.v1','{"layouts":{"test":{"accessToken":"fixture"}}}'],[edition,'4.0\n'],[race,'2']];
  assert.equal(to.restore(invalid).failed,invalid.length);
  assert.equal(to.data.size,0);
});

function snapshot(){
  return {format:'wf-plate-scene-1',app:{room:'world',cityTectonics:{cities:[{id:'court',attachments:null}]}},
    session:{format:'wf-plate-session-1',tick:5,actor:{x:0,y:0,z:0}},
    sharedPlate:{nativeRecording:{format:'wf-courtyard-movement-1',retention:30,checkpoints:[],details:[]}}};
}

test('0.3 native game scenes preserve empty and numeric movement histories exactly',()=>{
  const empty=snapshot(),active=snapshot();
  active.sharedPlate.nativeRecording.checkpoints.push([0,1,2,3,0,0,0,0,1024]);
  active.sharedPlate.nativeRecording.details.push([5,4,5,6,0,0,0,0,1024,16,1,0,1024]);
  const rows=[[scene,encode(empty)],[demo,encode(active)]];
  assert.deepEqual(profile(rows).collect(),rows);
  for(const change of [s=>s.sharedPlate.nativeRecording.location={latitude:1},
      s=>s.sharedPlate.nativeRecording.details.push([6,4,5,6,0,0,0,0,1024,16,1,0,1024]),
      s=>s.sharedPlate.nativeRecording.checkpoints.push(['bad',1,2,3,0,0,0,0,1024]),
      s=>s.app.cityTectonics.cities[0].attachments=['private'],
      s=>s.app.attachments=['private'],s=>s.app.token='private',s=>s.sharedPlate.nativeRecording.format='private']){
    const invalid=snapshot();change(invalid);
    assert.deepEqual(profile([[demo,encode(invalid)]]).collect(),[]);
  }
});

test('simulated furniture accounts and local plate drafts exclude credentials and Atlas imports',()=>{
  const house={homes:[{subscriptionId:'Courtyard workshops'}],residents:[],
    economy:{accounts:[{id:'sandbox-B0001',credits:10,license:1},{id:'local-player',credits:5,license:0}]}};
  const drafts={version:1,active:'plate-a',documents:[{document:{schema:1,id:'plate-a',name:'Mill',
    items:[],placements:[]},revision:1}]};
  const rows=[[housing,encode(house)],[workshop,encode(drafts)]];
  assert.deepEqual(profile(rows).collect(),rows);
  house.economy.accounts[0].privateKey='fixture';
  drafts.documents[0].document.id='earth-fixture-1';
  assert.deepEqual(profile([[housing,encode(house)],[workshop,encode(drafts)]]).collect(),[]);
  drafts.documents[0].document.id='plate-a';
  drafts.documents[0].origin={file:'example'};
  assert.deepEqual(profile([[workshop,encode(drafts)]]).collect(),[]);
});

test('preference strings and literal punctuation survive transport without executable code',()=>{
  const controls=encode({keyPages:{layout:{copies:[{name:"');throw Error('x'); // \u2028"}]}}});
  const rows=[['max.command-board.v1',controls],['max.world.viewport-resolution.v1','native'],
    ['max.world.center-resolution.v1','coarser'],['max.plate.follow-sightline','shoulder'],
    ['max.spiral.v1/extra/4','4,-2,1'],['max.plate.minimaps.v1','["first",2]']];
  const to=profile();
  assert.equal(to.restore(profile(rows).collect()).copied,rows.length);
  assert.deepEqual([...to.data],rows);
});

test('saved menu and keyboard copy bindings preserve exact geometry without transferring evidence',()=>{
  const key='max.command-board.v1';
  const profileData={movementMode:'both',hud:{left:-112,top:700},layouts:{apps:{'app.copy-evidence':'KeyG'}},
    keyPages:{'play.arcade':{copies:[{name:'Left',bindings:{'app.copy-evidence':'KeyF'}}]}}};
  const rows=[[key,encode(profileData)]],to=profile();
  assert.equal(to.restore(profile(rows).collect()).copied,1);
  assert.deepEqual([...to.data],rows);
  for(const invalid of ['fixture-token','Escape','KeyG ',['KeyG'],{token:'KeyG'}]){
    const changed=structuredClone(profileData);
    changed.layouts.apps['app.copy-evidence']=invalid;
    assert.deepEqual(profile([[key,encode(changed)]]).collect(),[]);
  }
  profileData.hud['app.copy-evidence']='KeyE';
  assert.deepEqual(profile([[key,encode(profileData)]]).collect(),[]);
  delete profileData.hud['app.copy-evidence'];
  profileData.keyPages['play.arcade'].copies[0].bindings.privateToken='KeyQ';
  assert.deepEqual(profile([[key,encode(profileData)]]).collect(),[]);
});

test('six fixed evidence-page mappings accept commands only, excluding titles, photos and secrets',()=>{
  const key='max.command-board.v1';
  const cases=[['page.copy-evidence',{'choose-game':'KeyJ'}],
    ['page.copy-evidence-game',{capture:'KeyG',import:'KeyW'}],
    ['page.copy-evidence-error',{retry:'KeyQ'}]];
  for(const [scope,map] of cases){
    for(const named of [false,true]){
      const rowsFor=bindings=>[[key,encode({movementMode:'both',layouts:{play:{jump:'Space'}},
        ...(named?{keyPages:{[scope]:{active:1,copies:[{name:'Alternate',bindings}]}}}:{layouts:{[scope]:bindings}})})]];
      const rows=rowsFor(map);
      assert.deepEqual(profile(rows).collect(),rows);
      const id=Object.keys(map)[0];
      for(const change of [{'game.private-title':'KeyA'}, {token:'KeyG'}, {photo:'content://test'},
          {[id]:'Escape'}, {[id]:'fixture-token'}, {[id]:{secret:'fixture'}}]){
        assert.deepEqual(profile(rowsFor({...map,...change})).collect(),[]);
      }
    }
  }
  assert.deepEqual(profile([[key,encode({layouts:{'page.copy-evidence-other':{retry:'KeyQ'}}})]]).collect(),[]);
});

test('offscreen HUD control positions and Android command IDs carry no recorder, location or photo values',()=>{
  const key='max.command-board.v1',box={x:-2.1,dy:.25,w:.12,h:.15,visible:false,removed:true};
  const hud={portrait:{'arcade.cinematic':{'app.copy-evidence':box}},
    landscape:{'course-side-spicy-multimode.projection':{'app.copy-evidence':{dx:1.7,dy:-3}}}};
  const layouts={
    'play.arcade':{'app.copy-evidence':'KeyF'},
    'page.android-options':{gps:'KeyG',wifi:'KeyW'},
    'page.android-recorder':{atlas:'KeyA',start:'Space',export:'KeyE'},
    'page.android-atlas':{maps:'KeyM',panel:'KeyP',surface:'KeyS'},
    'page.android-atlas-camera-0':{frame:'KeyF',north:'KeyN',east:'KeyE',review:'KeyR'},
    'page.android-atlas-view-1':{photo:'KeyC',pick:'KeyP',video:'KeyV'},
    'page.feature-shared-host':{server:'KeyS',database:'KeyD'}
  };
  const keyPages=Object.fromEntries(Object.entries(layouts).map(([scope,bindings])=>
    [scope,{active:1,copies:[{name:'Left',bindings}]}]));
  const rows=[[key,encode({hud,layouts,keyPages})]],to=profile();
  assert.deepEqual(to.restore(profile(rows).collect()),{copied:1,conflicts:0,failed:0});
  assert.deepEqual([...to.data],rows);
  for(const invalid of [{dx:'2'},{visible:'false'},{w:{credential:'fixture'}},{photo:'KeyF'}]){
    const changed=structuredClone(hud);
    Object.assign(changed.portrait['arcade.cinematic']['app.copy-evidence'],invalid);
    assert.deepEqual(profile([[key,encode({hud:changed})]]).collect(),[]);
  }
  for(const [scope,map] of [
    ['page.android-options',{gps:{latitude:1,longitude:2}}],['page.android-options',{gps:true}],
    ['page.android-recorder',{atlas:'private'}],['page.android-atlas-view-1',{photo:'data:image/jpeg;base64,fixture'}],
    ['page.android-atlas-camera-0',{frame:'session-1'}],['page.feature-shared-host',{server:'https://example.org/'}],
    ['page.android-atlas-maps',{'earth-private':'KeyA'}],['page.android-export',{'session-private':'KeyE'}]
  ]) assert.deepEqual(profile([[key,encode({layouts:{[scope]:map}})]]).collect(),[]);
});

test('Spiral rewards require a canonical claim and a retained, matching Workshop draft',()=>{
  const id='835f2a48-0d73-430e-a90d-54479c5d39db',other='ba0374e1-a981-490f-b2f5-d4741b246ef9';
  const draft=ref=>({document:{schema:1,id:ref,name:'Dev Spiral plate 1',items:[],placements:[]},revision:0});
  const book=ref=>encode({version:1,active:ref,documents:[draft(ref)]});
  const prefix='max.spiral.v1/reward/',claim=prefix+'1';
  const earned=[1,2,3,4].map(n=>['max.spiral.v1/earned/'+n,'1']);
  const rows=[[claim,id],...earned,[workshop,book(id)]],from=profile(rows);
  assert.deepEqual(from.collect(),rows);
  const to=profile();
  assert.deepEqual(to.restore(rows),{copied:6,conflicts:0,failed:0});
  assert.deepEqual(to.writes.slice(-2),[workshop,claim]);
  assert.equal(to.data.get(claim),id);
  assert.deepEqual(to.restore(rows),{copied:0,conflicts:0,failed:0});
  assert.deepEqual([...from.data],rows);
  const existing=profile([[workshop,book(id)],[claim,other]]);
  assert.equal(existing.restore(rows).conflicts,1);
  assert.equal(existing.data.get(claim),other);
  const stale=profile([[workshop,book(other)]]);
  assert.equal(stale.restore(rows).conflicts,2);
  assert.equal(stale.data.has(claim),false);
  const removed=profile(),read=removed.localStorage.getItem;
  let lookups=0;
  removed.localStorage.getItem=k=>{
    if(k===workshop && ++lookups===3) removed.data.delete(k);
    return read(k);
  };
  assert.equal(removed.restore(rows).failed,1);
  assert.equal(removed.data.has(claim),false);
  const malformed=[...['0','01','-2','1.2','9007199254740992'].map(n=>[prefix+n,id]),
    [claim,'fake'],[claim,id.toUpperCase()],[claim,other]];
  assert.deepEqual(profile([...malformed,[workshop,book(id)]]).collect(),[[workshop,book(id)]]);
  assert.deepEqual(profile([[claim,id]]).collect(),[]);
  assert.deepEqual(profile([[claim,id],[workshop,book(other)]]).collect(),[[workshop,book(other)]]);
  const unsafe=encode({documents:[{...draft(id),origin:{file:'fixture'}}]});
  assert.deepEqual(profile([[claim,id],[workshop,unsafe]]).collect(),[]);
  assert.equal(profile([[workshop,book(id)]]).restore([[claim,id]]).failed,1);
});

test('0.3 public map pins and display angles survive with exact keys and no replaced map edits',()=>{
  const map='backup-strats',id='f61303fa-64a3-4807-a51f-036e404272fe';
  const pin={id,mapId:map,name:'Pin 1',type:'directional',position:{x:8,y:1,z:12},
    yaw:0,pitch:0,roll:0,reach:96,enabled:true};
  const key=(m,i)=>'max.minimap-pin.v1/'+encode([m,i]),angle=key(map,null),row=key(map,id);
  const rows=[[row,encode(pin)],[angle,encode(Math.PI/2)]],source=profile(rows),to=profile();
  assert.deepEqual(source.collect(),rows);
  assert.deepEqual(to.restore(rows),{copied:2,conflicts:0,failed:0});
  assert.deepEqual([...to.data],rows);
  assert.deepEqual(to.restore(rows),{copied:0,conflicts:0,failed:0});
  const occupied=profile([[row,encode({...pin,enabled:false})],[angle,'0']]);
  assert.deepEqual(occupied.restore(rows),{copied:0,conflicts:2,failed:0});
  assert.deepEqual(occupied.writes,[]);
  const replacement=['max.minimap-set.v1/'+map,'fixture-private'];
  const newer=profile([replacement,...rows]);
  assert.deepEqual(newer.collect(),[]);
  assert.equal(newer.reads.includes(replacement[0]),false);
  const imported=profile([replacement]);
  assert.deepEqual(imported.restore(rows),{copied:0,conflicts:2,failed:0});
  assert.equal(imported.reads.includes(replacement[0]),false);
  for(const course of ['mark-bridge','rat-001','rat-100','world-proof-course','component-fork']){
    const editable=[key(course,id),encode({...pin,mapId:course,type:'point',enabled:false,reach:512})];
    assert.deepEqual(profile([editable]).collect(),[editable]);
  }
});

test('minimap transfer rejects custom labels, imports, private coordinates and malformed records',()=>{
  const map='backup-strats',id='f61303fa-64a3-4807-a51f-036e404272fe';
  const pin={id,mapId:map,name:'Pin 1',type:'point',position:{x:-3,y:1,z:0},
    yaw:0,pitch:0,roll:0,reach:96,enabled:true};
  const key=(m,i)=>'max.minimap-pin.v1/'+encode([m,i]),row=key(map,id);
  const invalid=[{name:'Private'}, {name:'Pin 01'}, {name:'Pin 0'}, {mapId:'mark-bridge'}, {id:'other'},
    {type:'photo'}, {epoch:'fixture'}, {enabled:1}, {yaw:-1}, {reach:7}, {reach:513}, {pitch:null},
    {position:{x:8,y:1,z:3,latitude:1}}, {position:{x:8,y:1,z:'3'}}, {identity:'fixture'}]
    .map(change=>[row,encode({...pin,...change})]);
  invalid.push([row,encode({epoch:'fixture',value:pin})],[row,'null'],[row+' ',encode(pin)],
    [key(map,'imported-id'),encode({...pin,id:'imported-id'})]);
  for(const value of ['null','-1','NaN','"1"','1e400',encode(2*Math.PI),encode({epoch:'other',value:1})])
    invalid.push([key(map,null),value]);
  for(const privateMap of ['earth-private','custom','rat-000','rat-101','backup-strats/secret','room']){
    invalid.push([key(privateMap,id),encode({...pin,mapId:privateMap})],[key(privateMap,null),'1']);
  }
  for(const record of invalid){
    assert.deepEqual(profile([record]).collect(),[]);
    assert.deepEqual(profile().restore([record]),{copied:0,conflicts:0,failed:1});
  }
});
