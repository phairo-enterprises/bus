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
