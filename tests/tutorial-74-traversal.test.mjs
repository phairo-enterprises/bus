// Synthetic local observations only. Run through the existing itinerary handlers,
// the tutorial visit's actual plate-ui initialization and the native recorder.
import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import {createVisit} from './tutorial-visit.mjs';
import {library} from '../plate/pass-app-library.js';
import {retainDriveObservations} from '../plate/pass-app-observations.js';
import {readPhoneTraversal} from '../plate/phone-traversal.js';
import {decodePhoneSource} from '../plate/phone-traversal-commands.js';
import {storeTraversal,readPhoneRoute} from '../plate/traversal-catalog.js';
import {itineraryMenu} from '../plate/traversal-itinerary.js';
import {createTraversalScene,sceneAnchor} from '../plate/traversal-scene.js';

const observations={schema:'wf.phone.traversal.v1',segments:[{samples:[
  {x:0,z:0,t:215,mode:'walk'},{x:1000,z:0,t:1215,mode:'walk'},
  {x:7000,z:0,t:2215,mode:'vehicle'},{x:8000,z:0,t:3215,mode:'walk'}
]}]};
const segment=readPhoneTraversal(observations).segments[0];
const row={id:'phone:'+'c'.repeat(64)};
function install(replay,visit=replay.begin()){
  replay.install(visit,row,segment,0,sceneAnchor(visit.initial));
}

test('074 · repeated drives have whole-itinerary positions and keep separate matches after reordering',async t=>{
  const trip='74'.repeat(16);
  const source=new TextEncoder().encode(JSON.stringify(observations)).buffer;
  const {id}=await decodePhoneSource(source);
  await storeTraversal({id,kind:'phone',filename:'Synthetic walk.json',source,points:4,savedAt:1});
  await retainDriveObservations([{trip,segment:3,start:15,samples:[
    {tMs:500,xMm:0,yMm:0},{tMs:1500,xMm:1000,yMm:0}]}],'test');
  let page,submit;
  const ctx={show(next){page=next;},currentVisit(){const saved=page;return ()=>page===saved;},
    edit(label,value,accept){page={label};submit=accept;}};
  const menu=()=>itineraryMenu(ctx,assert.fail);
  const press=id=>{
    const button=page.items.find(item=>item.id===id);
    assert(button,id+' on '+page.id);
    return button.run();
  };
  await menu();press('new');await submit('Duplicate drive');
  await press('drive');await press('segment-0');
  await press('phone');await press(id);await press('segment-0');
  await press('drive');await press('segment-0');
  const record=(await library('itineraries',null)).find(r=>r.name==='Duplicate drive');
  const read=()=>library('itineraries',record.id);
  const [first,foot,last]=record.legs;
  assert.notEqual(first.id,last.id);
  assert.deepEqual({...first,id:last.id},last);
  async function choose(kind,positions,match){
    await menu();press(record.id);press('leg-'+foot.id);press(kind);
    const items=page.items;
    assert.equal(items.length,2);
    assert.deepEqual(items.map(i=>i.id),positions[0]<positions[1]?[first.id,last.id]:[last.id,first.id]);
    for(const [i,drive] of [first,last].entries()){
      const label=items.find(q=>q.id===drive.id).label;
      assert(label.startsWith(positions[i]+'. Drive · original'),label);
      assert.equal(label.endsWith(' · 1 matches'),drive===match);
    }
    t.diagnostic(kind+' · '+items.map(q=>q.label).join(' / '));
  }
  for(const [kind,drive] of [['clock',first],['frame',last]]){
    await choose(kind,[1,3]);
    await press(drive.id);press('anchor');submit('0');await submit('15');
    press('evidence');await submit('Synthetic '+kind);
  }
  const before=await read();
  assert.deepEqual(before.matches.map(m=>[m.phone,m.drive,m.kind]),[[foot.id,first.id,'clock'],[foot.id,last.id,'frame']]);
  await menu();press(record.id);press('leg-'+last.id);await press('up');
  press('leg-'+last.id);await press('up');
  await choose('clock',[2,1],first);
  await choose('frame',[2,1],last);
  assert.deepEqual((await read()).matches,before.matches);
  assert.deepEqual((await readPhoneRoute(id)).observations[0].samples,observations.segments[0].samples);
});

for(const flight of [false,true])test('074 · native '+(flight?'flight':'movement')+' branch parks and resumes the original projection',t=>{
  const v=createVisit();t.after(()=>v.close());
  const {game,commands:{traversalScene:replay},env:{world}}=v,recorder=world.recorder;
  assert.equal(recorder.traversalScene,replay);
  const original=recorder.clockDomain;
  const visit=replay.begin();
  install(replay,visit);
  const samples=[];
  const check=(tick,time,visible)=>{
    const state=world.view(game.getState());
    const ghost=replay.sample(state);
    assert.equal(state.tick,tick);
    assert.equal(replay.inspect().time,time);
    assert.equal(Boolean(ghost?.ghost),visible);
    assert.equal(world.peerCount,0);
    assert.equal(world.live(),false);
    samples.push([tick,time,ghost?.x??null]);
    return ghost;
  };
  game.step(24);
  const start=check(24,415,true);
  const actor=structuredClone(game.getState().actor),record=structuredClone(original.save());
  const before=game.getState().worldFlight;
  assert.equal(recorder.freeze({flight}),true);
  assert.notEqual(recorder.clockDomain,original);
  assert.equal(recorder.privateFlight,flight);
  assert.equal(recorder.freeze(),false);
  if(flight)game.setWorldFlight(!before);
  assert.equal(recorder.step('right',12),12);
  assert.equal(check(36,415,false),null);
  assert.notEqual(game.getState().actor.x,actor.x);
  assert.throws(()=>replay.begin(),/Return from the movement branch/);
  assert.throws(()=>install(replay,visit),/Return from the movement branch/);
  assert(recorder.run(true));
  game.step(10);
  assert.equal(check(46,415,false),null);
  recorder.run(false);
  assert(recorder.return());
  assert.equal(recorder.clockDomain,original);
  assert.equal(game.getState().worldFlight,before);
  assert.deepEqual(game.getState().actor,actor);
  assert.deepEqual(recorder.history.save(),record);
  assert.deepEqual(check(24,415,true),start);
  game.step(1);
  assert(check(25,423,true).x>start.x);
  assert.equal(recorder.return(),false);
  t.diagnostic('tick, displayed ms, projected X · '+JSON.stringify(samples));
});

// Drive the replay boundary explicitly for impossible or stale host callbacks.
// The lawful branch above goes through actual recorder.freeze/step/run/return.
function fixture(tick=50){
  const state={mapId:'backup-strats',mode:'play',map:{worldLayout:{signature:'plate'}},
    tick,arrival:1,actor:{x:10,y:430,z:4},peers:[]};
  const original={},branch={},recorder={frozen:false,clockDomain:original};
  const replay=createTraversalScene(()=>state,null,recorder);
  install(replay);
  const sample=at=>{state.tick=at;return replay.sample(state);};
  function park(){
    recorder.frozen=true;recorder.clockDomain=branch;
    replay.suspend(branch,state,original);
  }
  function restore(proof=branch,restored=state){
    recorder.frozen=false;recorder.clockDomain=original;
    replay.resume(proof,restored);
  }
  function stopped(){
    assert.equal(sample(state.tick),null);
    assert.equal(replay.inspect().status,'Stopped · scene or clock changed');
    assert.equal(sample(350),null);
  }
  return {state,original,branch,recorder,replay,sample,park,restore,stopped};
}
test('074 · an unexpected rollback after placement retires the ghost until a new placement',()=>{
  const {replay,sample,stopped}=fixture(223);
  assert(sample(226));const end=sample(232);assert(end);assert.deepEqual(sample(232),end);
  assert.equal(sample(226),null);assert.equal(sample(232),null);stopped();
  install(replay);assert(sample(350)?.ghost);
});
test('074 · skipped car time advances the guard but allows equal samples and forward travel',()=>{
  for(const next of [350,170]){
    const {sample,replay,stopped}=fixture();
    assert(sample(170)?.ghost);
    assert.equal(sample(230),null);assert.match(replay.inspect().status,/Gap.*Car/);
    assert.equal(sample(230),null);
    if(next===350)assert(sample(next)?.ghost);
    else{assert.equal(sample(next),null);stopped();}
  }
});
for(const [reason,change] of Object.entries({
  'wrong detached history':p=>{p.park();p.restore({});},
  'stale proof at the identical tick':p=>{
    p.park();p.restore();
    const next={};
    p.recorder.frozen=true;p.recorder.clockDomain=next;
    p.replay.suspend(next,p.state,p.original);p.restore(p.branch);
  },
  'unproved freeze':p=>p.replay.suspend(p.branch,p.state,p.original),
  'missed freeze hook':p=>{p.recorder.frozen=true;p.sample(51);p.recorder.frozen=false;},
  'unrelated original history':p=>{
    p.recorder.frozen=true;p.recorder.clockDomain=p.branch;p.replay.suspend(p.branch,p.state,{});
  },
  'moved return boundary':p=>{p.park();p.state.tick++;p.restore();},
  'failed runtime restoration':p=>{p.park();p.restore(p.branch,null);},
  'changed clock domain':p=>{p.recorder.clockDomain={};},
  'changed arrival':p=>{p.park();p.state.arrival++;p.restore();},
  'changed authored layout':p=>{p.state.map.worldLayout.signature='later';},
  'non-integer tick':p=>{p.state.tick=51.25;}
}))test('074 · reject '+reason,()=>{
  const p=fixture();assert(p.sample(50));change(p);p.stopped();
});
test('074 · removal clears the branch association and a late return cannot retire the replacement',()=>{
  const p=fixture();
  p.park();p.replay.remove();p.restore();
  assert.equal(p.replay.inspect(),null);
  install(p.replay);p.park();p.replay.remove();
  p.recorder.frozen=false;p.recorder.clockDomain=p.original;
  install(p.replay);const first=p.sample(50);
  p.replay.resume(p.branch,null);assert.deepEqual(p.sample(50),first);
  assert(first?.ghost);
});
