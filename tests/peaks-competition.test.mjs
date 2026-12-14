import {recordedRunner} from '../plate/archived-runner.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createCourtyardMap} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {acceptedInput} from '../plate/native-movement-history.js';
import {compileMovement,MOVEMENT_COMPONENTS,PLATE_SCALE as unit,spawnPlateBody,stepPlateBody} from '../plate/plate-movement.js';
import {RAT_MAPS} from '../plate/rat-maps.js';
import {data} from '../plate/peaks-field-data.js';
import {unpackField} from '../plate/jungle-competition.js';
import {preparePeaksField,peaksField} from '../plate/peaks-competition.js';
import {junglePlayer} from '../plate/jungle-schedule.js';

const hub=sharedJungleWorld(createCourtyardMap(null,true));
const level=RAT_MAPS.find(map=>map.id===hub.sharedJungle.next);
const [profile,source]=await Promise.all([preparePeaksField(hub,level),unpackField(data,hub)]);

test('a full synthetic field has separate Jungle winners and a single defending chair per heat',()=>{
  const {qualifying,rows}=profile;
  assert.equal(rows.length,100);
  assert.equal(new Set(qualifying.winners).size,100);
  for(let i=0;i<100;i++){
    const places=qualifying.heat(i);
    assert.equal(places.length,100);
    assert.equal(new Set(places.map(r=>r.owner)).size,100);
    assert.ok(places.every(({owner,run,origin},j)=>owner!==junglePlayer && origin==='synthetic' &&
      run.number===j+1 && run.gates.length===3 && run.coins>=75));
    if(i)assert.equal(places[0].owner,qualifying.winners[i-1]);
    assert.equal(places[0].run.coins,1000);
    assert.equal(places[0].run.finish,29222);
    const [first,next]=places.sort((a,b)=>a.run.finish-b.run.finish);
    assert.ok(first.run.finish<next.run.finish);
    assert.equal(first.owner,qualifying.winners[i]);
    assert.equal(rows[i].owner,first.owner);
    assert.equal(rows[i].driver,first.owner);
  }
});

test('all compressed Peaks samples are exact native inputs from the same spawn through first contact',()=>{
  const movement=recordedRunner;
  const limit=unit*Math.max(level.exit[0],...level.platforms.map(([x,,w])=>x+w));
  const masks=Array.from({length:64},(_,m)=>acceptedInput([0,0,0,0,0,0,0,0,0,m,0,0,0]));
  let steps=0;
  assert.equal(new Set(source.runs.map(r=>JSON.stringify(r.commands))).size,100);
  for(const [i,{run}] of profile.rows.entries()){
    const body=spawnPlateBody(...level.spawn,level);
    assert.deepEqual(run.at(0),{x:49,y:454,z:0});
    let tick=0;
    for(const [mask,n] of source.runs[i].commands){
      for(let j=0;j<n;j++){
        stepPlateBody(body,masks[mask],movement,level,limit,false,null,tick,tick+1);
        const p=run.at(++tick);
        assert.equal(p.x*unit,body.x);
        assert.equal(p.y*unit,body.y);
        assert.equal(p.z*unit,body.z);
        const near=Math.abs(p.x-level.exit[0])<=32 && Math.abs(p.y-level.exit[1])<=60;
        assert.equal(near,tick===run.finish);
        steps++;
      }
    }
    assert.equal(tick,run.finish);
  }
  assert.equal(steps,56184);
});

test('spectating adds no competitor and an advance claim replaces one distinct rival',()=>{
  const view=peaksField(profile,{kind:'spectator'});
  assert.equal(view.view(0).length,100);
  // The common spawn is one point. Three takeoffs on the original shelf
  // separate the field by more than a body height before the first gap.
  const opening=view.view(20);
  assert.ok(opening.every(p=>p.x===104 && p.z===0));
  assert.deepEqual([...new Set(opening.map(p=>p.y))].sort((a,b)=>a-b),[360.875,398.0625,454]);
  assert.equal(view.order(452),null);
  const match=peaksField(profile,{kind:'advance'});
  const poses=match.view(0);
  assert.equal(poses.length,99);
  assert.equal(new Set(poses.map(r=>r.id)).size,99);
  assert.ok(poses.every(p=>p.strawman && p.kind==='strawman' && p.z===0 && p.x===49 && p.y===454));
  assert.ok(match.view(100).some(p=>p.x!==49));
  assert.equal(match.view(740).length,0);
  assert.deepEqual(match.order(452),{entries:100,order:[junglePlayer]});
  assert.deepEqual(match.order(453),{entries:100,order:[junglePlayer]});
  assert.deepEqual(match.order(454),{entries:100,order:['jungle-2',junglePlayer]});
  assert.equal(match.order(739).order.length,100);
  const defense=peaksField(profile,{kind:'advance'},'jungle-1').view(0);
  assert.equal(defense.length,99);
  assert.ok(defense.some(p=>p.id==='jungle-1'));
  assert.throws(()=>peaksField(profile,{kind:'race'}));
});

test('a changed destination or shelf cannot borrow the registered field',async()=>{
  for(const edit of [m=>m.spawn[0]++,m=>m.exit[0]--,m=>m.platforms[1][1]++,m=>m.next='rat-002',
      m=>m.id='rat-003',m=>m.checkpoints=[{}],m=>m.depthCourse={},m=>m.coins=[{}]]){
    const candidate=structuredClone(level);
    edit(candidate);
    await assert.rejects(preparePeaksField(hub,candidate),/does not match/);
  }
  await assert.rejects(preparePeaksField({...hub,sharedJungle:{...hub.sharedJungle,raceRecordId:'other'}},level),/does not match/);
});
